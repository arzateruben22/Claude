// Orangewood Studio shares the taproom street scene and collision grid. Its garage, home
// and roof terrace stay open at every hour. All distances below are in metres.
import type { Placement, P2 } from '../../engine/venue-def';
import type { Emitter } from '../../engine/geom';

export const HOUSE_NAME = 'Orangewood Studio';
export const SHOP_SIGN = 'OC TIRES';
/** the building in src/data/anaheim/drive.json that the house replaces: x, z (dm), width, depth (dm), height (dm), angle (mrad) */
export const HOUSE_BLD = [-49686, -83552, 473, 380, 58, 1814] as const;

const CX = HOUSE_BLD[0] / 10, CZ = HOUSE_BLD[1] / 10, W = HOUSE_BLD[2] / 10, D = HOUSE_BLD[3] / 10;
/** the street batch's box angle for this footprint (Blocks.ts building(): width along the face) */
export const ANGLE = -HOUSE_BLD[5] / 1000;
const C = Math.cos(ANGLE), S = Math.sin(ANGLE);
export const HALF_W = W / 2, DEPTH = D;
/** the frame: U along the west face (north), V into the building (east), O the face's middle (game x, z) */
export const U: P2 = [-C, S], V: P2 = [-S, -C];
export const O: P2 = [CX + (D / 2) * S, CZ + (D / 2) * C];
export const toGame = (a: number, b: number): P2 => [O[0] + a * U[0] + b * V[0], O[1] + a * U[1] + b * V[1]];
export const toFrame = (x: number, z: number): P2 => { const dx = x - O[0], dz = z - O[1]; return [dx * U[0] + dz * U[1], dx * V[0] + dz * V[1]]; };
/** the car's heading (Physics psi: forward is sin, cos) when it faces the shop */
export const FACE_SHOP = Math.atan2(V[0], V[1]);

/** the venue prompt's point and radius (§16.2: 30 m round the forecourt point; Diamond Boulevard's 48 m is 115 m away) */
export const FORECOURT = { x: -5026, z: -8358, r: 30 };
/** South Dupont Drive's east leg (drive.json link 632), which the forecourt opens off */
export const DUPONT_X = -5031.6;
export const DUPONT_KERB = 7.8;

// Little enamel signs. Stroke runs are quads in the one street batch,
// so there is no atlas allocation or texture upload at the doorstep.
const lettering: Record<string, string> = {
  O:'75557', C:'74447', T:'72222', R:'65755',
  E:'74747', S:'74717', U:'55557', D:'65556', I:'72227', P:'75744',
};
export function letters(text: string, scale: number, draw: (l:number,r:number,lo:number,hi:number)=>void) {
  const origin=(text.length*4-1)/2;
  for (let i=0;i<text.length;i++) {
    const glyph=lettering[text[i]];
    if (!glyph) continue;
    for (let y=0;y<5;y++) {
      const mask=Number(glyph[y]);
      for (let j=0;j<3;) {
        if (!(mask & (4>>j))) { j++; continue; }
        const left=j++;
        while (j<3 && (mask & (4>>j))) j++;
        draw((4*i+left-origin)*scale,(4*i+j-origin)*scale,(1.5-y)*scale,(2.5-y)*scale);
      }
    }
  }
}

// Both approaches use these exact world coordinates. The walking renderer
// subtracts its local origin when emitting the pole and front/back strokes.
export const STUDIO_POST = { x: DUPONT_X + DUPONT_KERB + 1.7, z: FORECOURT.z - 4.8, text: 'P STUDIO' } as const;
export function postLetters(emit: (x0: number, x1: number, y0: number, y1: number, z: number) => void) {
  const { x, z, text } = STUDIO_POST;
  for (const k of [-1,1]) letters(text, 0.1, (l,r,lo,hi) =>
    emit(x+k*l, x+k*r, 2.92+lo, 2.92+hi, z+k*0.08));
}

/** the layout, in frame metres ([u, v]); heights in metres */
export const L = {
  /** the shop storey; its flat roof is the studio's floor and the landing's */
  floorY: 4.0,
  /** the studio's ceiling above its floor, and the top of the studio's roof (two storeys, about 7.6 m) */
  ceil: 2.75, top: 7.6,
  /** the front of the shop you can walk into by day: the bay with the lift and the counter */
  front: { a0: -6, a1: 8, b0: 0, b1: 9 },
  /** the roll-up door (open by day), a second bay that stays shut, the shop's side door (lit at night) */
  bay: { a0: -5, a1: -1, h: 3.4 },
  bay2: { a0: -14, a1: -10, h: 3.4 },
  door: { a0: 4.4, a1: 5.4, h: 2.2 },
  /** the service counter */
  counter: { a0: 2.2, a1: 7.0, b: 5.6 },


  /** the outside stair (rising north along the face), the landing (the porch, empty in slice 2), the studio */
  stair: { a0: 8.4, a1: 14.5, b0: -2.15, b1: -0.15 },
  landing: { a0: 14.5, a1: 18.0, b0: -2.45, b1: 0.4 },
  studio: { a0: 12, a1: 20, b0: 0.4, b1: 6.4 },
  studioDoor: { a0: 15.2, a1: 17 },
  patioDoor: { a0: 16.5, a1: 18.3 },
  terrace: { a0: 12, a1: 20, b0: 6.4, b1: 12 },
  /** the window east toward the 57, over the desk */
  eastWindow: { a0: 13.4, a1: 16.4, y0: 0.95, y1: 2.25 },
  /** the window west over the forecourt (Diamond Boulevard's lights a block west) */
  westWindow: { a0: 17.2, a1: 19.4, y0: 1.0, y1: 2.2 },
  /** the foot of the stair */
  gate: [8.15, -0.75] as P2,
  mailbox: [6.8, -3.35] as P2,
  /** the dark neon spot over the side door (the Restored TIRES Neon is an Ultra card) */
  neon: { a0: 3.6, a1: 6.2, y: 3.0 },
  /** the sign board over the bays */
  sign: { a: -7.6, w: 8.4, y: 4.47, h: 1.3 },
  /** your car's stall in the forecourt, facing the shop, and the drivable apron round it */
  car: { a: 0.6, b: -8.5 },
  apron: { half: 6.0, end: -9.0 },
  /** the forecourt's concrete, from the Dupont kerb to the face */
  forecourt: { a0: -16, a1: 21 },
};

/** the drivable apron from South Dupont Drive into the forecourt, ending short of the shop (game metres, x0 z0 x1 z1) */
export function apronLine(): [number, number, number, number] {
  const [bx] = toGame(L.car.a, 0);
  const b0 = (DUPONT_X - bx) / V[0];
  const [x0, z0] = toGame(L.car.a, b0), [x1, z1] = toGame(L.car.a, L.apron.end);
  return [x0, z0, x1, z1];
}
/** the stall your car is staged at (game metres; psi faces the shop) */
export function carStall() { const [x, z] = toGame(L.car.a, L.car.b); return { x, z, psi: FACE_SHOP }; }

const P = (type: string, id: string, at: P2, rot = 0, opts?: Placement['opts']): Placement => ({ type, id, at, rot, opts });
/** what's in it: the studio's furniture and the six fixed starter pieces, the shop's counter, lift and tyres, the forecourt's stacks and the mailbox.
 *  rot turns the piece about y (0: its front faces -v, toward the forecourt); opts.y raises it off its floor. */
const OBJECTS: Placement[] = [
  // the studio (floor at L.floorY)
  P('bed', 'bed', [18.95, 4.9], Math.PI / 2),
  P('couch', 'couch', [17.15, 2.45], -Math.PI / 2),
  P('rug', 'rug', [15.9, 2.9]),
  P('coffee-table', 'coffee-table', [15.6, 2.9]),
  P('kitchenette', 'kitchenette', [12.45, 3.9], Math.PI / 2),
  P('desk', 'desk', [14.9, 5.95], Math.PI),
  P('chair', 'desk-chair', [14.9, 5.2]),
  P('starter', 'doormat', [16.1, -0.25], 0, { piece: 'doormat' }),
  P('starter', 'desk-lamp', [14.3, 6.0], 0, { piece: 'desk-lamp', y: 0.76 }),
  P('starter', 'key-hook', [14.9, 0.55], 0, { piece: 'key-hook', y: 1.45 }),
  P('starter', 'cork-board', [13.2, 0.55], 0, { piece: 'cork-board', y: 1.25 }),
  P('starter', 'wall-clock', [12.15, 2.6], Math.PI / 2, { piece: 'wall-clock', y: 2.05 }),
  P('starter', 'potted-plant', [12.55, 5.9], 0, { piece: 'potted-plant' }),
  // the shop (ground floor)
  P('counter', 'counter', [(L.counter.a0 + L.counter.a1) / 2, L.counter.b], 0, { len: L.counter.a1 - L.counter.a0 }),
  P('lift', 'lift', [-3.0, 5.0], Math.PI / 2),
  P('tyre-rack', 'rack-back', [0.6, 8.4], Math.PI, { len: 5 }),
  P('tyre-rack', 'rack-side', [-5.5, 6.0], -Math.PI / 2, { len: 4 }),
  P('compressor', 'compressor', [7.3, 7.8]),
  // the forecourt
  P('tyres', 'stack-1', [-8.0, -1.0], 0, { n: 5 }), P('tyres', 'stack-2', [-8.9, -1.1], 0, { n: 4 }), P('tyres', 'stack-3', [-8.4, -2.0], 0, { n: 6 }),
  P('tyres', 'stack-4', [-15.2, -1.0], 0, { n: 5 }), P('tyres', 'stack-5', [-16.1, -1.3], 0, { n: 3 }),
  P('tyres', 'stack-6', [2.6, -0.9], 0, { n: 4 }),
  P('mailbox', 'mailbox', L.mailbox),
  P('air', 'air-pump', [-6.8, -0.7]),
];

/** the lights (frame u, v as x, z): the studio's pendant and the desk lamp, the shop's tubes, the side door's lamp and
 *  the forecourt's pole (ch 1: on after dark; ch 0: on while lit inside; ch 2: the shop's, on while it's open) */
const LIGHTS: Emitter[] = [
  { x: 16, y: L.floorY + 2.3, z: 10.5, i: 5, ch: 1, reach: 7 },
  { x: 16.0, y: L.floorY + 2.55, z: 3.4, i: 7, ch: 0, reach: 7 },
  { x: 14.3, y: L.floorY + 1.15, z: 6.0, i: 3, ch: 0, reach: 3 },
  { x: -2.5, y: 3.4, z: 4.5, i: 8, ch: 2, reach: 9 }, { x: 4.6, y: 3.4, z: 4.5, i: 8, ch: 2, reach: 9 },
  { x: 4.9, y: 2.55, z: -0.35, i: 6, ch: 1, reach: 6, down: 2.5 },
  { x: 16.2, y: L.floorY + 2.3, z: -0.4, i: 4, ch: 1, reach: 5, down: 2.3 },
  { x: -11.0, y: 6.2, z: -14.0, i: 9, ch: 1, reach: 16, down: 6.2 },
];

export const HOUSE_DEF = {
  name: HOUSE_NAME, anchor: [CX, CZ] as P2, frame: { origin: O, u: U, v: V },
  lights: LIGHTS, objects: OBJECTS,
};
