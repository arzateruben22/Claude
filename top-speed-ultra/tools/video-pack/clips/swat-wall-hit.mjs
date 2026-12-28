// Into the SWAT wall: the run is over, the result card.
import { clip } from './e-common.mjs';
await clip({ name: 'swat-wall-hit', seconds: 12, time: process.env.TIME ?? 'night', seed: +(process.env.SEED ?? 12), road: 'CA-91 East', s: 12020, lane: 1, mph: 180, heat: 5, settle: 7, lanes: [[-99, 1]], wall: 13399, plan: (p, f) => p.evaluate((f) => {
  const g = window.__game, D = window.__D, P = g.phys, w = g.chase.wall.list[0];
  if (w.live && w.s - P.s < 190) { D.free = true; D.lane = 0; }                                                                         // over into the lane it shuts, too late
}, f) });
