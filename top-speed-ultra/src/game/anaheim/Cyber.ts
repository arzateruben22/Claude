import { harborApproach } from './city-v2/HarborZone';
// Futuristic Anaheim (owner, 2026-12-16 ~3:17 PM PT: "Yes like incorporate futuristic cyberpunk looking buildings and
// signs throughout Anaheim"; owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md). One deterministic look per building
// from its seed (the extract's position): every lot keeps its footprint, orientation and height; only its skin, its
// neon edges, its lit windows, a crown on the tall ones and its signs are new. Everything here goes into the tile's
// own batch (vertex colour plus a light code in the spare paving coordinate: StreetMesh's Batch.code) or onto the
// sign list the district draws in one mesh (Neon.ts). No new draw call per building, no new light.
import { atPanel, strip } from './GridSigns';
import type { Batch } from './StreetMesh';
import { NEON, BLADES, BOARDS, BLADE0, BOARD0, FASCIA0, artOf, type NeonSign, type Glint } from './Neon';
import { key, type Link, type StreetGraph } from './StreetGraph';
import { drivewayAt } from './Forecourts';
import { CANTINA_GROUND } from './Claudina';
import { ORIGIN as LOT57, SITE } from '../../onfoot/lot57/coords';

// Integer hash: the extract's seeds are positions, so neighbours' seeds are close; mixing keeps the neon colours
// and the crowns from running in stripes down a block.
export const mix = (n:number) => {
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return (n ^ (n >>> 15)) >>> 0;
};
// The Ultra tokens (PROJECT_OC_STYLE_GUIDE.md: obsidian, liquid silver, ice blue, platinum) per district, in the
// order Blocks and Footprints use (0 downtown, 1 resort, 2 elsewhere): dark glass and metal beside bright panels,
// so a street reads futuristic by day and the neon has something dark to glow against by night.
export const SKIN = [
  [0x1f2733, 0x2c313a, 0x6a5a4c, 0xc2c8ce, 0x3b424b, 0x1a2a31],   // obsidian, graphite, bronze metal, platinum, gunmetal, smoked teal
  [0xd3d9df, 0xb4bec8, 0x9dbdd2, 0xe3e1db, 0xa7b4c0, 0xe9edf1],   // platinum, silver, ice blue, pearl, steel, white
  [0x4b525b, 0xa5adb5, 0x8aacc0, 0x30353d, 0x6a7580, 0x58626d],   // gunmetal, silver, ice, graphite, steel, slate
];
// Curtain glass: dark obsidian, liquid silver, ice blue (spandrels and mullions are drawn by the shader, code 6).
const CURTAIN = [0x1c2a38, 0x6f8598, 0x456f8d, 0x24323f];
export const GLAZE = [
  [0x1d3142, 0x284656, 0x2e3e55],
  [0x3b6a86, 0x4a7f97, 0x355972],
  [0x2b4558, 0x355b6c, 0x3a4c5e],
];
const COPING = [0xb7bec6, 0xe4e8ec, 0x98a1aa];
const CANOPY = [0x232a35, 0x2f3c4c, 0x3a3346, 0x1f3238];
const TUBES = [NEON.cyan, NEON.magenta, NEON.purple, NEON.amber, NEON.mint, NEON.ice];

export interface Look {
  hash:number;
  wall:number; glass:number[]; coping:number; canopy:number;
  curtain:number;             // curtain-glass colour, 0 for an ordinary wall
  tube:number; second:number; // neon edge colours, tube 0 for none
  kind:number; phase:number;  // light code (1 steady, 2 flickering) and its phase
  windows:number;             // lit-window pattern (0..4)
}
export function look(seed:number, district:number, height:number, office=false, house=false):Look {
  const hash = mix(seed + 977 * district);
  const tube = house ? (hash % 3 === 0 ? TUBES[(hash >>> 3) % TUBES.length] : 0)
    : hash % 3 !== 0 ? TUBES[(hash >>> 3) % TUBES.length] : 0;
  let second = TUBES[(hash >>> 7) % TUBES.length];
  if (second === tube) second = TUBES[((hash >>> 7) + 2) % TUBES.length];
  const glassy = !house && height >= 9 && (office || district === 0 || height >= 14) && (hash >>> 11) % 3 !== 0;
  return {
    hash, tube, second,
    wall: house ? SKIN[2][(hash >>> 5) % 6] : SKIN[district][(hash >>> 5) % 6],
    glass: GLAZE[district],
    coping: COPING[district],
    canopy: CANOPY[(hash >>> 9) % CANOPY.length],
    curtain: glassy ? CURTAIN[(hash >>> 13) % CURTAIN.length] : 0,
    kind: (hash >>> 15) % 7 === 0 ? 2 : 1,
    phase: (hash >>> 4) % 1024,
    windows: (hash >>> 17) % 5,
  };
}
// Five lit-window patterns at night: scattered offices, horizontal bands, a few full floors, mostly lit, mostly dark.
// (A shop's ground floor on its street face is always lit, as before.)
export function litWindow(l:Look, face:number, floor:number, shop:boolean) {
  if (shop && floor === 0) return true;
  const h = l.hash >>> 20;
  switch (l.windows) {
    case 0: return (h + face * 7 + floor * 3) % 5 < 2;
    case 1: return floor % 2 === (h & 1);
    case 2: return (floor + h) % 4 === 0;
    case 3: return (h + face + floor) % 6 !== 0;
    default: return (h + face * 3 + floor) % 7 === 0;
  }
}

// A neon tube is any quad followed by its light code.
function tube(b:Batch, l:Look, colour:number, v:number[], kind=l.kind) {
  b.quad(colour, ...v);
  b.code(kind, l.phase);
}
// A vertical tube on a corner, facing out along the corner's diagonal (o), so it reads from both streets.
export function cornerTube(b:Batch, l:Look, x:number, z:number, ox:number, oz:number, lo:number, hi:number, colour=l.tube) {
  const r = 0.12, px = x + ox * 0.05, pz = z + oz * 0.05, rx = oz * r, rz = -ox * r;
  tube(b, l, colour, [px - rx, lo, pz - rz, px + rx, lo, pz + rz, px + rx, hi, pz + rz, px - rx, hi, pz - rz]);
}
// A horizontal tube along a face: centre (cx, cz), outward normal (nx, nz), from l to r along the face's tangent
// (nz, -nx), standing `out` metres off the wall.
export function bandTube(b:Batch, l:Look, cx:number, cz:number, nx:number, nz:number, from:number, to:number,
                         lo:number, hi:number, out:number, colour=l.tube, kind=l.kind) {
  const ax = cx + nx * out, az = cz + nz * out;
  tube(b, l, colour, [ax + from * nz, lo, az - from * nx, ax + to * nz, lo, az - to * nx,
    ax + to * nz, hi, az - to * nx, ax + from * nz, hi, az - from * nx], kind);
}

// A crown on a tall roof (14 m and up): an antenna mast, a halo ring, stepped setbacks with neon edges, or a sign
// frame; a blinking red beacon on top of each. Codes 3-5: the first thing the frame governor drops.
// (x, z) centre, (w, d) extents along (cos a, -sin a) and (sin a, cos a), as Batch.box takes them.
// Masts and beacons are two crossed quads each (four triangles, not a box's ten): they read the same from any side.
function post(b:Batch, x:number, z:number, y0:number, y1:number, r:number, angle:number, colour:number, kind:number, phase:number) {
  const c = Math.cos(angle) * r, s = Math.sin(angle) * r;
  b.quad(colour, x - c, y0, z + s, x + c, y0, z - s, x + c, y1, z - s, x - c, y1, z + s);
  b.code(kind, phase);
  b.quad(colour, x - s, y0, z - c, x + s, y0, z + c, x + s, y1, z + c, x - s, y1, z - c);
  b.code(kind, phase);
}
export function crown(b:Batch, l:Look, x:number, z:number, w:number, d:number, angle:number, roof:number,
                      neon:NeonSign[], glints:Glint[], front:[number,number], mast=false) {
  const type = mast ? 0 : (l.hash >>> 21) % 4, c = Math.cos(angle), s = Math.sin(angle);
  const metal = 0x2b3139, beacon = (y:number, px=x, pz=z) => post(b, px, pz, y - 0.2, y + 0.2, 0.24, angle, NEON.red, 3, l.phase);
  const small = Math.min(w, d);
  if (type === 0 || small < 9) {
    const mast = Math.min(9, 3 + roof * 0.12);
    post(b, x, z, roof, roof + mast, 0.17, angle, metal, 4, 0);
    beacon(roof + mast + 0.17);
    return;
  }
  if (type === 1) {
    // A halo: ten tube segments in a ring above the roof, on a short mast.
    const r = Math.min(9, small * 0.32), y = roof + 2.6, n = 8, colour = l.tube || l.second;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
      const x0 = x + r * Math.cos(a0), z0 = z + r * Math.sin(a0), x1 = x + r * Math.cos(a1), z1 = z + r * Math.sin(a1);
      b.quad(colour, x0, y, z0, x1, y, z1, x1, y + 0.42, z1, x0, y + 0.42, z0);
      b.code(5, l.phase);
    }
    post(b, x, z, roof, roof + 4.8, 0.16, angle, metal, 4, 0);
    beacon(roof + 4.97);
    return;
  }
  if (type === 2) {
    // A stepped setback in the wall's colour, a neon edge round its top and a mast above.
    const w1 = w * 0.6, d1 = d * 0.6, h1 = 2.8, h2 = 2.2;
    b.box(x, roof + h1 / 2, z, w1, h1, d1, angle, l.curtain || l.wall);
    b.codeBox(4, 0);
    const colour = l.tube || l.second;
    for (let j = 0; j < 4; j++) {
      const end = j % 2 === 1, sign = j < 2 ? 1 : -1;
      const nx = sign * (end ? c : s), nz = sign * (end ? -s : c), half = (end ? d1 : w1) / 2, depth = (end ? w1 : d1) / 2;
      bandTube(b, l, x + nx * depth, z + nz * depth, nx, nz, -half, half, roof + h1 - 0.22, roof + h1 - 0.06, 0.03, colour, 5);
    }
    post(b, x, z, roof + h1, roof + h1 + h2 + 1.6, 0.17, angle, metal, 4, 0);
    beacon(roof + h1 + h2 + 1.77);
    return;
  }
  // A sign frame: two posts and a rooftop board facing the street.
  const [nx, nz] = front, span = Math.min(12, Math.max(w, d) * 0.62), t = span / 4;
  const bx = x + nx * small * 0.2, bz = z + nz * small * 0.2;
  for (const u of [-span * 0.38, span * 0.38]) post(b, bx + nz * u, bz - nx * u, roof, roof + 1.45, 0.13, angle, metal, 4, 0);
  const cell = FASCIA0 + [27, 24, 23, 3, 21, 22, 4][(l.hash >>> 9) % 7];
  sign(neon, glints, bx, bz, Math.atan2(nx, nz), roof + 1.4 + t / 2, span, t, cell, true, l.phase, false);
  beacon(roof + 1.6 + t + 0.4, bx + nz * span * 0.45, bz - nx * span * 0.45);
}

// A sign on the list, with its reflection's foot on the street in front of it (`foot` metres out along its normal,
// or straight below for a sign over the road).
export function sign(neon:NeonSign[], glints:Glint[], x:number, z:number, h:number, y:number, w:number, t:number,
                     cell:number, two:boolean, phase:number, glint=true, foot=2.2) {
  neon.push({ x, z, y, h, w, t, cell, two, phase: (phase % 1024) / 1024 });
  if (!glint) return;
  glints.push({ x: x + Math.sin(h) * foot, z: z + Math.cos(h) * foot, colour: artOf(cell).colour,
    width: Math.min(1.1, Math.max(0.35, w * 0.22)), reach: Math.min(26, 10 + y * 0.8), y });
  // (neon pass 2) and a pool of its colour on the ground under it
  if (w >= 2.4) glints.push({ x: x + Math.sin(h) * (foot + 0.6), z: z + Math.cos(h) * (foot + 0.6), colour: artOf(cell).colour, width: 0.5, reach: 1, pool: Math.min(9, 3 + w * 0.8) });
}
// A blade sign beside a shopfront: one stacked word, at right angles to the facade, both faces readable.
// (cx, cz) the facade's centre, (nx, nz) its outward normal, u along its tangent (nz, -nx); `face` the facade's half
// width and `name` the shop's own name board (Shopfronts.fascia). The blade never covers the name, from any angle: it
// hangs above the board's top, or, where the roof is too low for that, past the board's end with half a metre
// between; a shopfront too narrow for either gets none.
export function blade(neon:NeonSign[], glints:Glint[], l:Look, cx:number, cz:number, nx:number, nz:number,
                      u:number, roof:number, face:number, name:{half:number;top:number}|null, cap=Infinity) {
  // (`cap`: the highest the blade's top may reach: under the bottom of a sign standing on the roof behind it)
  const t = 2.9, out = 0.75, side = Math.sign(u) || 1;
  let y = Math.min(3.5 + t / 2, roof + 1.2, cap - t / 2);
  if (name) {
    const above = Math.max(3.5, name.top + 0.25) + t / 2;
    if (above <= roof + 1.7 && above + t / 2 <= cap) y = above;
    else if (name.half + 0.5 + 0.1 <= face - 0.15) u = side * Math.max(Math.abs(u), name.half + 0.6);
    else return;
  }
  if (y - t / 2 < 2.7) return;
  const x = cx + nx * out + nz * u, z = cz + nz * out - nx * u;
  sign(neon, glints, x, z, Math.atan2(nz, -nx), y, 0.8, t, BLADE0 + (l.hash >>> 6) % BLADES.length, true, l.phase, false);
  glints.push({ x: x + nx * 1.6, z: z + nz * 1.6, colour: BLADES[(l.hash >>> 6) % BLADES.length].colour,
    width: 0.4, reach: 16, y });
}
// Hotels get a hotel's name; everything else draws from the shops and services. (Indexes into FASCIA.)
const HOTELS = [3, 4, 21];
// (neon pass 2: the second block's twelve names, cells 56 to 67, join the shops)
const SHOPS = [0, 1, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 23, 24, 25, 26, 27, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67];
export function fasciaFor(l:Look, hotel=false) {
  return FASCIA0 + (hotel ? HOTELS[(l.hash >>> 5) % HOTELS.length] : SHOPS[(l.hash >>> 5) % SHOPS.length]);
}
// The game's own brands on the tallest walls; holographic panels on mid-height ones.
export const boardFor = (l:Look, holo:boolean) =>
  BOARD0 + (holo ? 5 + (l.hash >>> 8) % 3 : (l.hash >>> 8) % 5);

// Overhead neon gates across the main corridors (owner's brief: Lincoln Avenue downtown and Harbor Boulevard; State
// College Boulevard by the ballpark too, the third arterial of the drive): one mid-block on every other long block,
// so never at a junction's signals (at the link's ends) and never on a ramp's link (the gantries). A beam on posts,
// a tube under it and a two-faced board over the lanes: 8 m clear under the beam (7.4 m was the brief's floor).
// The posts have no collision, so they stand only where no car drives: each one at least 0.5 m off every link's paved
// width (the other carriageway, a turn lane, an unnamed connector) and off the turnarounds and driveways. On a divided
// road one gate spans both carriageways (built by whichever of the pair comes first), its posts on the two outer
// walks and a third in the median only when the median is wide enough to keep it clear; a gate whose posts can't all
// stand clear is not built. tests/anaheim-neon.mjs checks every post against every link.
const GATES = [27, 22, 23, 24, 26, 8];
const CORRIDOR = /Harbor Boulevard|State College Boulevard|Lincoln Avenue/;
function wantsGate(road:Link) {
  if (road.departure || road.arrival) return false;
  // (the long shopping streets: about every other long block)
  if (strip(road.label)) return road.path().len >= 170 && mix(road.id * 5 + 1) % 2 === 0;
  if (!CORRIDOR.test(road.label)) return false;
  const lincoln = /Lincoln Avenue/.test(road.label), p = road.path();
  if (p.len < 110 || (lincoln && mix(road.id * 7 + 3) % 2)) return false;
  return !(lincoln && p.sample(p.len / 2).z > -11871);
}
export function postClear(g:StreetGraph, x:number, z:number) {
  return g.near(x, z).every(r => r.gap(x, z) > 0.5) && !g.onReturn(x, z, 0.5) && !drivewayAt(x, z, 0.5);
}
// The other carriageway of a divided road: same name, one way, the opposite heading, beside this one.
function partner(g:StreetGraph, road:Link, q:{x:number;z:number;h:number}) {
  let best:{road:Link; s:number; d:number} | null = null;
  if (road.twoWay) return best;
  for (const r of g.near(q.x, q.z)) {
    if (r === road || r.twoWay || r.label !== road.label || r.departure || r.arrival) continue;
    const pp = r.path(), pq = pp.project(q.x, q.z, pp.len / 2);
    if (pq.s < 0 || pq.s > pp.len || Math.abs(pq.d) > 40 || Math.cos(pp.heading(pq.s) - q.h) > -0.94) continue;
    if (!best || Math.abs(pq.d) < Math.abs(best.d)) best = { road: r, s: pq.s, d: pq.d };
  }
  return best;
}
/** a gate's posts at station s: on the outer walks of the road (and its other carriageway), in the median where it is wide */
function gateAt(g:StreetGraph, road:Link, s:number) {
  const p = road.path(), q = p.sample(s), half = road.width + 1.15, other = partner(g, road, q);
  const boards = [{ x: q.x, z: q.z }];
  let A = p.at(s, -half), B = p.at(s, half), mid: {x:number;z:number} | null = null;
  if (other) {
    const pp = other.road.path(), centre = pp.at(other.s, 0), side = Math.sign(p.project(centre.x, centre.z, s).d) || 1;
    const away = -(Math.sign(other.d) || 1), median = Math.abs(other.d) - road.width - other.road.width;
    A = p.at(s, -side * half);
    B = pp.at(other.s, away * (other.road.width + 1.15));
    boards.push({ x: centre.x, z: centre.z });
    if (median >= 1.6) {
      const m = p.at(s, side * (road.width + median / 2));
      if (postClear(g, m.x, m.z)) mid = m;
    }
  }
  return { q, other, boards, A, B, mid };
}
// (the shopping streets) a post clear of the palms and lamps, which stand every 19 m from s = 17 (Blocks.streetside), of
// the pylons and totems half way between them, and of the route panels (GridSigns.ts)
const rowClear = (road:Link, s:number) => { const u = ((s - 17) % 19 + 19) % 19; return ((u > 3.4 && u < 7.6) || (u > 11.4 && u < 15.6)) && !atPanel(road, s); };
export function gates(b:Batch, g:StreetGraph, id:number) {
  for (const road of g.cells.get(id) ?? []) {
    if (!wantsGate(road)) continue;
    const p = road.path();
    let s = p.len / 2;
    if (strip(road.label)) {
      // the station nearest mid-block where every post stands in a gap
      let found = false;
      for (let k = 0; k <= 80 && !found; k++) {
        const t = p.len / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2);
        if (t < 50 || t > p.len - 50 || !rowClear(road, t)) continue;
        const o = partner(g, road, p.sample(t));
        if (o && !rowClear(o.road, o.s)) continue;
        s = t; found = true;
      }
      if (!found) continue;
    }
    const { q, other, boards, A, B, mid } = gateAt(g, road, s), h = q.h;
    if (key(q.x, q.z) !== id || harborApproach(q.x,q.z)) continue;
    if (other && wantsGate(other.road) && other.road.id < road.id) continue;   // its partner builds this one
    if (!postClear(g, A.x, A.z) || !postClear(g, B.x, B.z) || Math.hypot(B.x - A.x, B.z - A.z) > 45) continue;
    const metal = 0x2b3139, posts = mid ? [A, B, mid] : [A, B];
    for (const post of posts) b.box(post.x, 4.2, post.z, 0.3, 8.4, 0.3, h, 0x66757f);   // (painted steel: 0x2b3139 was a black bar by day)
    b.gates.push(posts.map(({ x, z }) => ({ x, z })));
    const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const beam = Math.atan2(-uz, ux), cx = (A.x + B.x) / 2, cz = (A.z + B.z) / 2, nx = Math.sin(beam), nz = Math.cos(beam), r = len / 2;
    b.box(cx, 8.25, cz, len + 0.3, 0.32, 0.3, beam, metal);
    const colour = [NEON.cyan, NEON.magenta, NEON.purple, NEON.amber][mix(road.id) % 4];
    for (const side of [-1, 1]) {
      const ox = cx + nx * side * 0.16, oz = cz + nz * side * 0.16;
      b.quad(colour, ox - ux * r, 8.1, oz - uz * r, ox + ux * r, 8.1, oz + uz * r, ox + ux * r, 8.2, oz + uz * r, ox - ux * r, 8.2, oz - uz * r);
      b.code(1, mix(road.id) % 1024);
    }
    boards.forEach((at, i) => {
      const cell = FASCIA0 + GATES[(mix(road.id + 11) + i) % GATES.length];
      sign(b.neon, b.glints, at.x, at.z, h, 8.42 + 0.85, 6.8, 1.7, cell, true, mix(road.id + i), true, 0);
    });
  }
}
// A neon banner on a street lamp's mast (the masts that carry no fabric banner): one stacked word, both faces
// readable along the street, hung on the walk side of the mast so it never overhangs the lanes; its streak falls on
// the kerb lane in front of it. (x, z) the mast, h the street's heading, (ox, oz) outward from the road.
export function lampBanner(b:Batch, x:number, z:number, h:number, ox:number, oz:number, n:number, kerb:{x:number;z:number}) {
  const i = mix(n * 31 + 7) % BLADES.length, cell = BLADE0 + i;
  sign(b.neon, b.glints, x + ox * 0.5, z + oz * 0.5, h, 5.1, 0.72, 2.3, cell, true, mix(n) % 1024, false);
  b.glints.push({ x: kerb.x, z: kerb.z, colour: BLADES[i].colour, width: 0.45, reach: 20, y: 5.1 });
}
// A pylon sign behind the walk of a wide street (the tall roadside signs of the old motor-hotel strips, made our own):
// a dark post, the business's name on top and under it its own sub-sign, a neon cap and a neon stripe down the post,
// both faces readable along the street; its streak falls on the kerb lane. (x, z) its foot, h the street's heading.
// The sub-sign belongs to the name: the business's own holographic panel where it has one, else a plain OPEN /
// PARKING / ABIERTO strip. (The game's own brand boards stay on the tall walls and the street gates.)
const SUBS = [25, 26, 28, 29];   // PARKING (blinking arrow), OPEN 24 HOURS (scrolling), ABIERTO · OPEN, OPEN LATE
const NAMES = SHOPS.filter(i => !SUBS.includes(i) && i !== 27);   // the businesses (and our own dealer and garage)
export function pylon(b:Batch, x:number, z:number, h:number, n:number, kerb:{x:number;z:number}) {
  const k = mix(n * 17 + 3), metal = 0x2b3139, name = FASCIA0 + NAMES[k % NAMES.length];
  const art = artOf(name), colour = art.colour;
  const holo = BOARDS.findIndex(o => o.holo && o.text === art.text);
  const top = holo >= 0 ? 6.4 : 7.35;
  b.box(x, top / 2, z, 0.42, top, 0.42, h, metal);
  b.box(x, top / 2 + 0.1, z, 0.12, top - 0.6, 0.46, h, colour);
  b.codeBox(1, k % 1024);
  b.box(x, 9.47, z, 4.3, 0.1, 0.14, h, colour);
  b.codeBox((k >>> 4) % 5 === 0 ? 2 : 1, k % 1024);
  if (holo >= 0) sign(b.neon, b.glints, x, z, h, 7.35, 3.4, 1.7, BOARD0 + holo, true, k, false);
  else sign(b.neon, b.glints, x, z, h, 7.85, 3.4, 0.85, FASCIA0 + SUBS[(k >>> 3) % SUBS.length], true, k, false);
  sign(b.neon, b.glints, x, z, h, 8.86, 4.2, 1.05, name, true, k >>> 2, false);
  b.glints.push({ x: kerb.x, z: kerb.z, colour, width: 0.5, reach: 22, y: 8 });
}
// Neon pass 2: a totem behind the walk of the four corridors, in the gaps the pylons leave: one stacked word 4.4 m tall
// on a short dark foot, both faces readable along the street, a tube up its spine. Same ground rule as the pylons.
export function totem(b:Batch, x:number, z:number, h:number, n:number, kerb:{x:number;z:number}) {
  const k = mix(n * 29 + 11), i = k % BLADES.length, colour = BLADES[i].colour, t = 4.4;
  b.box(x, 0.8, z, 0.34, 1.6, 0.34, h, 0x2b3139);
  b.box(x, 1.6 + t / 2, z, 0.1, t, 0.5, h, colour);
  b.codeBox((k >>> 5) % 6 === 0 ? 2 : 1, k % 1024);
  sign(b.neon, b.glints, x, z, h, 1.65 + t / 2, 1.1, t, BLADE0 + i, true, k, false);
  b.glints.push({ x: kerb.x, z: kerb.z, colour, width: 0.45, reach: 18, y: 4 });
}
// A neon sleeve up a lamp's mast (2.9 to 7.1 m), in one colour per street, and its streak at the kerb.
const SLEEVES = [NEON.cyan, NEON.magenta, NEON.purple, NEON.ice, NEON.mint];
export function mastSleeve(b:Batch, x:number, z:number, h:number, road:number, kerb:{x:number;z:number}) {
  const colour = SLEEVES[mix(road * 13 + 5) % SLEEVES.length];
  b.box(x, 5, z, 0.17, 4.2, 0.17, h, colour);
  b.codeBox(1, mix(road) % 1024);
  b.glints.push({ x: kerb.x, z: kerb.z, colour, width: 0.3, reach: 18, y: 5 });
}
// A venue's own ground (the Diamond lot's site, Vega & Vinnie's court and car park): it stays dry at night, so no
// streak lies on it, whoever's light it would be.
export function onVenueGround(x:number, z:number) {
  const [a, b, c, d] = CANTINA_GROUND, lx = x - LOT57.x, lz = z - LOT57.z;
  return (lx > SITE.x0 && lx < SITE.x1 && lz > SITE.z0 && lz < SITE.z1) || (x > a && x < c && z > b && z < d);
}
// The street lamps' reflections (the lamps this tile owns; a neighbour's pool is baked here too, its streak not).
export function lampGlints(b:Batch, id:number) {
  const seen = new Set<string>();
  for (const l of b.lamps) {
    const k = Math.round(l.x * 2) + ',' + Math.round(l.z * 2);
    if (key(l.x, l.z) !== id || seen.has(k) || b.dryLamps.has(l)) continue;
    seen.add(k);
    b.glints.push({ x: l.x, z: l.z, colour: 0xffb46b, width: 0.5, reach: 22, y: 7.7 });
  }
}
