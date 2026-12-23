// The Schefller, inside: what each place may draw (build plan, section 10). One switch a state: index.ts asks `seen`
// which windows the camera can look out of, and the street is only drawn through those. The budgets are the whole
// frame, people and shadows included; tests/schefller.mjs holds every state to them.
import * as THREE from 'three';
import type { DrawState } from './levels';
import { LANDING_WINDOW } from './core';
import { ROOF_Y, STAIR_A, type Stair } from './levels';
import { WINDOW } from './floor';
import { LOBBY } from './lobby';

export type Tier = 'low' | 'hd';
/** [draw calls, triangles], the whole frame */
export const BUDGET: Record<DrawState, Record<Tier, [number, number]>> = {
  street: { low: [121, 249000], hd: [205, 695000] }, lobby: { low: [110, 170000], hd: [240, 450000] },
  lift: { low: [80, 110000], hd: [180, 300000] }, stairs: { low: [80, 110000], hd: [180, 300000] }, floor: { low: [80, 110000], hd: [180, 300000] }, roof: { low: [140, 235000], hd: [320, 640000] },
};
const frustum = new THREE.Frustum(), m = new THREE.Matrix4(), b = new THREE.Box3();
export const aim = (c: THREE.Camera) => { c.updateMatrixWorld(); frustum.setFromProjectionMatrix(m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); };
const sees = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => { b.min.set(x0, y0, z0); b.max.set(x1, y1, z1); return frustum.intersectsBox(b); };
/** is the lobby's glass front in view from inside? (after `aim`) */
export const seesFront = (c: THREE.Vector3, y: number) => c.z < LOBBY.front && !(c.x > LOBBY.x1 && c.z > LOBBY.az1) && sees(LOBBY.x0, y, LOBBY.front, LOBBY.x1, y + LOBBY.ceiling, LOBBY.front + 0.1);
/** the window at the end of a hallway? From round the corner in the long hall it is hidden */
export const seesEnd = (c: THREE.Vector3, y: number) => c.z > -100.1 && c.x < 14.4 && sees(14, y + WINDOW.sill, WINDOW.z0, 14.4, y + WINDOW.head, WINDOW.z1);
/** the glass door onto the deck, from inside the top of its stair? */
export const seesDeck = (c: THREE.Vector3, s: Stair) => sees(s.dx0, ROOF_Y, s.door - 0.05, s.dx1, ROOF_Y + 2.15, s.door + 0.05) && c.y > ROOF_Y - 0.4;
/** a stair's doorway, from inside the stair: with it out of view the hall behind it needn't be drawn */
export const seesDoorway = (y: number, s: Stair) => sees(s.dx0 - 0.1, y, s.door - 0.2, s.dx1 + 0.1, y + 2.3, s.door + 0.2);
/** a landing's window, from the flights either side of it (`half` its landing's height, `next` the storey over it)? */
export const seesLanding = (c: THREE.Vector3, half: number, next: number) => { const L = LANDING_WINDOW, z = STAIR_A.door + STAIR_A.entry + STAIR_A.run + STAIR_A.half; return c.z > STAIR_A.door - 0.5 && sees(STAIR_A.mid - L.half, half + L.sill, z, STAIR_A.mid + L.half, next + L.over, z + 1.4); };
