// The fifth star, the shout, the SWAT wall called on the radio and passed close.
import { clip } from './e-common.mjs';
await clip({ name: 'heat-5-swat', seconds: 17, time: 'sunset', seed: +(process.env.SEED ?? 31), road: 'CA-91 East', s: 11950, lane: 2, mph: 180, heat: 4, settle: 7, shut0: true, lanes: [[-99, 2], [7, 1]], plan: (p, f) => p.evaluate((f) => {
  const g = window.__game, X = g.chase, D = window.__D, P = g.phys, w = X.wall.list[0];
  if (X.heat < 5) X.bar.bar = f < 80 ? Math.min(X.bar.bar, 4.93) : 4.9999;                                              // the fifth star, by the game's own step
  else if (!D.put) { D.put = 1; window.__wallAt(780, X.t); }                                                        // the wall takes its place, out of sight
  D.back = 0;
  if (D.put && w.live) { const m = w.s - P.s; if (m < 210 && m > -24) D.off = -0.7; else if (m < -24) { D.off = 0; if (m > -140) D.back = 1; } }   // past it: a look back
  g.input.c.lookBack = !!D.back;
}, f) });
