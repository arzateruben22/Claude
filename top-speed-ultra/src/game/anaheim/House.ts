import * as THREE from 'three';
import { Batch } from './StreetMesh';
import { key } from './StreetGraph';
import { ANGLE, DEPTH, HALF_W, HOUSE_DEF, L, SHOP_SIGN, V, apronLine, toGame, DUPONT_X } from '../../onfoot/venues/house/def';
import { LANE_W } from '../world/Path';

// The house from the street (PROJECT_OC_HOUSE.md §16.2, slice 2): Mara's tyre shop at street level with a raised false
// front and our hand-painted MARA'S TYRES board, two roll-up bays, the side door with its lamp, tyre stacks and the
// air pump on the forecourt; an outside steel stair up the west face to a small landing (the porch, empty for now), a
// mailbox at its foot; the studio on the roof, about 6 x 8 m, its windows lit after dark. The neon spot over the side
// door stays dark (the Restored TYRES Neon is a later card). Everything sits in the street batch (no new draw call)
// from the same frame and layout the walking page builds from (onfoot/venues/house/def.ts), except the open bay: a
// tiny mesh of its own that the game shows while the shop is open (venueClock, District.setShop).

/** the street tile the house is drawn with (StreetMesh's tile key of the footprint's centre) */
export const HOUSE_TILE = key(HOUSE_DEF.anchor[0], HOUSE_DEF.anchor[1]);

const stucco = 0xd8c6a2, base = 0x8c7c62, trim = 0x2e4a3c, coping = 0xf0e6cc, shutter = 0x8c9298, slat = 0x6e747a;
const steel = 0x3b4045, siding = 0xe9dfc9, roof = 0x4a4440, door = 0x3a5a76, glass = 0x34474f, warm = -0xffd39a;
const concrete = 0xa39d92, apron = 0x8f8a80, joint = 0x7c776e, paint = 0xe8e4d8, rubber = 0x1e1e20, rubber2 = 0x2a2a2d;

/** a point of the frame at height y */
const at = (a: number, b: number, y: number): [number, number, number] => { const [x, z] = toGame(a, b); return [x, y, z]; };

function kit(b: Batch) {
  /** a box: u from a0 to a1, v from b0 to b1, y from y0 to y1 */
  const box = (a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, c: number) => {
    const [x, z] = toGame((a0 + a1) / 2, (b0 + b1) / 2);
    b.box(x, (y0 + y1) / 2, z, a1 - a0, y1 - y0, b1 - b0, ANGLE, c);
  };
  /** a wall face in the plane v = bb, facing the forecourt */
  const face = (a0: number, a1: number, bb: number, y0: number, y1: number, c: number) =>
    b.quad(c, ...at(a0, bb, y0), ...at(a1, bb, y0), ...at(a1, bb, y1), ...at(a0, bb, y1));
  /** flat ground */
  const flat = (a0: number, a1: number, b0: number, b1: number, y: number, c: number) =>
    b.quad(c, ...at(a0, b0, y), ...at(a1, b0, y), ...at(a1, b1, y), ...at(a0, b1, y));
  /** a tyre lying flat: an octagon from two turned boxes, the tread band darker */
  const tyre = (a: number, bb: number, y: number, k: number) => {
    const [x, z] = toGame(a, bb);
    b.box(x, y + 0.11, z, 0.62, 0.22, 0.62, ANGLE + k, k % 2 ? rubber : rubber2);
    b.box(x, y + 0.11, z, 0.62, 0.22, 0.62, ANGLE + k + Math.PI / 4, rubber);
  };
  return { box, face, flat, tyre };
}

/** the kerb of South Dupont Drive's east leg, as the frame's v at a given u */
const kerbV = (a: number) => { const kerbX = DUPONT_X + LANE_W + 0.6; const [x0] = toGame(a, 0); return (kerbX - x0) / V[0]; };

export function house(b: Batch) {
  const { box, face, flat, tyre } = kit(b);
  const H = L.floorY, front = 5.2, bayTop = L.bay.h;
  // ---------------------------------------------------------------- the forecourt
  const { a0: fa0, a1: fa1 } = L.forecourt;
  b.quad(concrete, ...at(fa0, kerbV(fa0), 0.004), ...at(fa1, kerbV(fa1), 0.004), ...at(fa1, 0, 0.004), ...at(fa0, 0, 0.004));
  // the drivable apron (StreetGraph's forecourt link), a little darker, with its joints and your stall's lines
  const [x0] = apronLine(); const startV = Math.max(kerbV(L.car.a), (x0 - toGame(L.car.a, 0)[0]) / V[0]);
  const ha = L.apron.half, ca = L.car.a;
  flat(ca - ha, ca + ha, startV, L.apron.end + 3, 0.012, apron);
  for (let v = startV + 6; v < L.apron.end; v += 6) flat(ca - ha, ca + ha, v - 0.04, v + 0.04, 0.016, joint);
  for (const s of [-1.35, 1.35]) flat(ca + s - 0.06, ca + s + 0.06, L.car.b - 2.9, L.car.b + 2.7, 0.018, paint);
  flat(ca - 1.41, ca + 1.41, L.car.b + 2.64, L.car.b + 2.76, 0.018, paint);
  // yellow bollards mark where the apron ends by the shop (the car stops at the stall)
  for (const s of [-ha + 0.3, ha - 0.3]) for (const v of [-11, -7, -3.4]) box(ca + s - 0.09, ca + s + 0.09, v - 0.09, v + 0.09, 0, 0.95, 0xd9b43a);
  // ---------------------------------------------------------------- the shop: the whole footprint, one storey
  box(-HALF_W, HALF_W, 0, DEPTH, 0, H, stucco);
  face(-HALF_W, HALF_W, -0.02, 0, 0.6, base);
  // the parapet round the roof and its coping, the raised false front over the bays
  for (const [a0, a1, b0, b1] of [[-HALF_W, HALF_W, DEPTH - 0.25, DEPTH], [-HALF_W, -HALF_W + 0.25, 0, DEPTH], [HALF_W - 0.25, HALF_W, 0, DEPTH],
    [-HALF_W, L.studio.a0, 0, 0.25], [L.studio.a1, HALF_W, 0, 0.25]] as const) box(a0, a1, b0, b1, H, H + 0.5, stucco);
  box(-HALF_W - 0.05, HALF_W + 0.05, -0.08, 0.05, H + 0.45, H + 0.6, coping);
  box(-15.5, 0.5, -0.1, 0.3, H, front, stucco);
  box(-15.6, 0.6, -0.16, 0.36, front, front + 0.16, coping);
  // the board (its lettering is on the street atlas: Signals.ts houseSigns) on its dark green frame
  box(L.sign.a - L.sign.w / 2 - 0.12, L.sign.a + L.sign.w / 2 + 0.12, -0.2, -0.1, L.sign.y - L.sign.h / 2 - 0.1, L.sign.y + L.sign.h / 2 + 0.1, trim);
  // a rooftop condenser and a vent stack, so the roofline isn't bare from the freeway
  box(-12, -9.6, 18, 20, H, H + 1.2, 0x9aa1a3); box(4, 4.6, 26, 26.6, H, H + 1.6, steel);
  // the two roll-up bays (the first opens by day: houseOpenBay), their drums and green housings
  for (const bay of [L.bay, L.bay2]) {
    face(bay.a0, bay.a1, -0.04, 0, bayTop, shutter);
    for (let y = 0.3; y < bayTop; y += 0.38) face(bay.a0, bay.a1, -0.05, y, y + 0.05, slat);
    box(bay.a0 - 0.2, bay.a1 + 0.2, -0.45, 0, bayTop, bayTop + 0.4, trim);
    for (const a of [bay.a0 - 0.12, bay.a1 + 0.12]) box(a - 0.06, a + 0.06, -0.12, 0, 0, bayTop, trim);
  }
  // the shop window and the side door, its lamp (lit after dark: a pool on the forecourt) and the dark neon spot
  face(0.2, 3.8, -0.04, 0.9, 2.6, glass); box(0.1, 3.9, -0.2, 0, 0.8, 0.9, trim);
  face(L.door.a0, L.door.a1, -0.04, 0, L.door.h, door);
  face(L.door.a0 + 0.25, L.door.a1 - 0.25, -0.05, 1.35, 1.95, warm);
  box(L.door.a0 - 0.08, L.door.a1 + 0.08, -0.1, 0, L.door.h, L.door.h + 0.1, trim);
  { const [x, z] = toGame((L.door.a0 + L.door.a1) / 2, -0.25); b.box(x, 2.55, z, 0.3, 0.14, 0.24, ANGLE, -0xfff0d0); b.lamps.push({ x, z }); }
  box(L.neon.a0, L.neon.a1, -0.14, -0.04, L.neon.y - 0.25, L.neon.y + 0.25, 0x2b2826);
  for (let i = 0; i < 5; i++) box(L.neon.a0 + 0.25 + i * 0.47, L.neon.a0 + 0.55 + i * 0.47, -0.17, -0.13, L.neon.y - 0.16, L.neon.y + 0.16, 0x5b3030);
  // tyre stacks, the air pump, the mailbox at the stair's foot
  for (const o of HOUSE_DEF.objects) {
    const [a, v] = o.at;
    if (o.type === 'tyres') for (let k = 0; k < Number(o.opts?.n ?? 4); k++) tyre(a, v, k * 0.22, k);
    else if (o.type === 'air') { box(a - 0.2, a + 0.2, v - 0.15, v + 0.15, 0, 1.3, 0xa8352a); box(a - 0.14, a + 0.14, v - 0.18, v - 0.14, 0.85, 1.15, 0xf0e6cc); }
    else if (o.type === 'mailbox') { box(a - 0.04, a + 0.04, v - 0.04, v + 0.04, 0, 1.0, steel); box(a - 0.24, a + 0.24, v - 0.16, v + 0.16, 1.0, 1.32, trim); }
  }
  // ---------------------------------------------------------------- the stair, the landing, the studio
  const st = L.stair, ld = L.landing, n = 21, run = (st.a1 - st.a0) / n, rise = H / n;
  for (let i = 0; i < n; i++) box(st.a0 + i * run, st.a0 + (i + 1) * run + 0.02, st.b0, st.b1, (i + 1) * rise - 0.05, (i + 1) * rise, steel);
  for (const v of [st.b0, st.b1 - 0.06]) b.quad(steel, ...at(st.a0, v, 0), ...at(st.a1, v, H - 0.3), ...at(st.a1, v, H), ...at(st.a0, v, 0.3));
  b.quad(steel, ...at(st.a0, st.b0 - 0.02, 0.95), ...at(st.a1, st.b0 - 0.02, H + 0.95), ...at(st.a1, st.b0 - 0.02, H + 1.0), ...at(st.a0, st.b0 - 0.02, 1.0));
  box(ld.a0, ld.a1, ld.b0, ld.b1, H - 0.15, H, steel);
  for (const [a, v] of [[ld.a0, ld.b0], [ld.a1, ld.b0], [st.a0 + 0.05, st.b0]] as const) box(a - 0.05, a + 0.05, v - 0.05, v + 0.05, 0, H, steel);
  box(ld.a0, ld.a1, ld.b0 - 0.03, ld.b0 + 0.03, H + 0.95, H + 1.0, steel);
  box(ld.a1 - 0.03, ld.a1 + 0.03, ld.b0, 0.4, H + 0.95, H + 1.0, steel);
  for (let a = ld.a0 + 0.5; a < ld.a1; a += 0.5) box(a - 0.015, a + 0.015, ld.b0 - 0.015, ld.b0 + 0.015, H, H + 0.97, steel);
  const sd = L.studio, top = L.top - 0.3;
  box(sd.a0, sd.a1, sd.b0, sd.b1, H, top, siding);
  box(sd.a0 - 0.3, sd.a1 + 0.3, sd.b0 - 0.35, sd.b1 + 0.3, top, L.top, roof);
  for (let a = sd.a0 + 0.5; a < sd.a1; a += 0.5) face(a - 0.02, a + 0.02, sd.b0 - 0.01, H, top, 0xd2c6ae);
  face(L.studioDoor.a0, L.studioDoor.a1, sd.b0 - 0.03, H, H + 2.1, door);
  face(L.westWindow.a0, L.westWindow.a1, sd.b0 - 0.03, H + L.westWindow.y0, H + L.westWindow.y1, warm);
  for (const w of [L.westWindow]) face(w.a0 - 0.08, w.a1 + 0.08, sd.b0 - 0.02, H + w.y0 - 0.1, H + w.y0, trim);
  b.quad(warm, ...at(L.eastWindow.a0, sd.b1 + 0.03, H + L.eastWindow.y0), ...at(L.eastWindow.a1, sd.b1 + 0.03, H + L.eastWindow.y0),
    ...at(L.eastWindow.a1, sd.b1 + 0.03, H + L.eastWindow.y1), ...at(L.eastWindow.a0, sd.b1 + 0.03, H + L.eastWindow.y1));
  { const [x, z] = toGame(16.2, -0.4); b.box(x, H + 2.3, z, 0.22, 0.12, 0.2, ANGLE, -0xfff0d0); }
  // the forecourt's one lamp pole, by the second bay
  { const [x, z] = toGame(-11, -14); b.box(x, 3.1, z, 0.16, 6.2, 0.16, ANGLE, 0x777e80); b.box(x, 6.2, z, 0.5, 0.12, 0.3, ANGLE, -0xffe4b0); b.lamps.push({ x, z }); }
}

/** the open bay (by day, while Mara's in): the shutter rolled up into its drum, the shop's lit inside, the lift's posts */
export function houseOpenBay(mat: THREE.Material) {
  const b = new Batch(), { box, face } = kit(b), bay = L.bay;
  face(bay.a0, bay.a1, -0.08, 0, bay.h, 0x3b352e);
  face(bay.a0, bay.a1, -0.09, 2.9, bay.h, 0x6a645a);
  face(bay.a0, bay.a1, -0.09, 0, 0.12, 0x56514a);
  for (const a of [bay.a0 + 0.9, bay.a1 - 0.9]) face(a - 0.12, a + 0.12, -0.1, 0, 2.2, 0xc9a227);
  face(bay.a0 + 0.6, bay.a1 - 0.6, -0.1, 1.05, 1.25, 0x8a7a40);
  box(bay.a0 - 0.1, bay.a1 + 0.1, -0.5, -0.1, bay.h - 0.2, bay.h + 0.05, 0x707880);
  const mesh = b.mesh(mat); mesh.name = 'house-open-bay';
  return mesh;
}

/** the board's lettering, painted into the street atlas's last name slot (Signals.ts keeps that slot free) */
export const SIGN_SLOT = { x: 768, y: 840, w: 256, h: 40 };
export function paintHouse(c: CanvasRenderingContext2D) {
  const { x, y, w, h } = SIGN_SLOT;
  c.save();
  c.fillStyle = '#f1e6cc'; c.fillRect(x, y, w, h);
  c.strokeStyle = '#a8352a'; c.lineWidth = 2; c.strokeRect(x + 3, y + 3, w - 6, h - 6);
  c.fillStyle = '#a8352a'; c.font = 'italic bold 27px Georgia, "Times New Roman", serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(SHOP_SIGN, x + w / 2, y + h / 2 + 1, w - 22);
  c.restore();
}
export function houseSigns(pos: number[], uv: number[]) {
  const { x, y, w, h } = SIGN_SLOT, s = L.sign, v = -0.22;
  const u0 = (x + 1) / 1024, u1 = (x + w - 1) / 1024, t = 1 - (y + 1) / 1024, bt = 1 - (y + h - 1) / 1024;
  // (read from the forecourt: the board's left end is the north one, +u)
  const left = at(s.a + s.w / 2, v, s.y + s.h / 2), right = at(s.a - s.w / 2, v, s.y + s.h / 2), down = -s.h;
  const corner = (p: [number, number, number], dy: number) => [p[0], p[1] + dy, p[2]];
  const tl = corner(left, 0), tr = corner(right, 0), br = corner(right, down), bl = corner(left, down);
  pos.push(...tl, ...br, ...tr, ...tl, ...bl, ...br);
  uv.push(u0, t, u1, bt, u1, t, u0, t, u0, bt, u1, bt);
}
