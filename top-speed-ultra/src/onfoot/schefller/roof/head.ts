// The tops of the two stairs: the last landing, the walls and ceiling over the flight that comes up to it, a wall where
// a flight up would be, and a glass door onto the deck. Made like every other room in here (../room.ts), so it is lit
// by the same lamps. y is 0 at the deck; drawn in the stair's own frame, as ../core.ts stairModule.
import { GLYPH, Room, TERRAZZO } from '../room';
import { UV } from '../atlas';
import { LANDING_WINDOW, STAIR_DOOR, STEEL, wall, WHITE } from '../core';
import type { Stair } from '../levels';

const DARK = 0x24282c, TOP = 2.6;
export function stairHead(s: Stair, view: boolean) {
  const r = new Room(`head-${s.id}`, 0.42, 0.14), W = 2.4, E = s.entry, D = E + s.run + s.half, L = LANDING_WINDOW, P = { accent: 1, step: 0.9 }, K = 0.9, e = 0.008;
  r.at(s.mid, 0, s.door, s.dir > 0 ? 0 : Math.PI, () => {
    r.flat(-W, 0, W, E, 0, 0xffffff, { kind: TERRAZZO, step: 0.8 }); r.flat(-W, 0, W, E, -0.18, WHITE, { step: 1.2 }, false); r.quad([W, -0.18, E], [-W, -0.18, E], [-W, 0, E], [W, 0, E], 0xe8dfcc);
    r.flat(-W, 0, W, D, TOP, WHITE, { step: 1.2 }, false);
    for (const [x, f] of [[-W, 1], [W, -1]] as [number, 1 | -1][]) { wall(r, 'x', x, f, 0, D, 0, TOP, WHITE, [], { step: 0.9 }); wall(r, 'x', x + f * e, f, 0.13, E, 0, K, 0xffffff, [], P); }
    wall(r, 'z', D, -1, -W, W, 0, TOP, WHITE, view ? [[-L.half, L.half, 0, L.over]] : [], { step: 0.9 });
    wall(r, 'z', 0.13, 1, -W, W, 0, TOP, WHITE, [[-0.7, 0.7, 0, STAIR_DOOR]], { step: 0.9 });
    // where a flight up would be: a wall to the ceiling, in the roof's colour, with its R
    wall(r, 'z', E - 0.02, -1, -W, 0.06, 0, TOP, 0xffffff, [], P); wall(r, 'z', E + 0.02, 1, -W, 0.06, -0.18, TOP, WHITE, [], { step: 0.9 }); wall(r, 'x', 0.06, 1, E - 0.02, E + 0.02, 0, TOP, 0xffffff, [], { accent: 1 });
    r.quad([-0.75, 0.75, E - 0.032], [-1.65, 0.75, E - 0.032], [-1.65, 2.1, E - 0.032], [-0.75, 2.1, E - 0.032], 0xffffff, { kind: GLYPH, uv: UV.R, accent: 1, emit: 0.12 });
    r.quad([-0.7, 0, 0.13], [-0.7, 0, 0], [-0.7, STAIR_DOOR, 0], [-0.7, STAIR_DOOR, 0.13], DARK); r.quad([0.7, 0, 0], [0.7, 0, 0.13], [0.7, STAIR_DOOR, 0.13], [0.7, STAIR_DOOR, 0], DARK); r.flat(-0.7, 0, 0.7, 0.13, STAIR_DOOR, DARK, {}, false);
    const lamp = (z: number, i: number) => { r.cyl(0, z, TOP - 0.07, TOP, 0.17, 0.2, 10, 0xffffff, { emit: 1, cap: false, light: false }); r.flat(-0.12, z - 0.12, 0.12, z + 0.12, TOP - 0.071, 0xffffff, { emit: 1 }, false); r.lampAt(0, TOP - 0.3, z, i, 6); }; lamp(0.62, 1.5);
    r.lampAt(1.2, TOP - 0.4, E + s.run, 1.1, 5);
    if (view) r.openings.push({ p: r.world([-L.half, -0.7, D]), u: r.turned([2 * L.half, 0, 0]), v: [0, 1.4, 0], n: r.turned([0, 0, -1]), i: 2.4 });
  });
  return r;
}
/** the glass door's frame, both faces; the pane goes in it. Its own frame of reference is the stair leaf's (core.ts) */
export function glassLeaf() {
  const r = new Room('roof-leaf', 0.85, 0.05), T = 0.08, H = STAIR_DOOR;
  for (const [x0, x1, y0, y1] of [[-0.7, -0.7 + T, 0.01, H], [0.7 - T, 0.7, 0.01, H], [-0.7 + T, 0.7 - T, 0.01, 0.12], [-0.7 + T, 0.7 - T, H - T, H]]) r.box(x0, y0, 0.045, x1, y1, 0.085, DARK, { light: false });
  for (const z of [0.0, 0.1]) r.box(-0.5, 0.8, z, -0.46, 1.4, z + 0.03, STEEL, { light: false });
  return r;
}
export const LEAF_PANE = [[-0.62, 0.12, 0.065], [0.62, 0.12, 0.065], [0.62, STAIR_DOOR - 0.08, 0.065], [-0.62, STAIR_DOOR - 0.08, 0.065]];
