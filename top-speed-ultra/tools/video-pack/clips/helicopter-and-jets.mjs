// Night, Heat 5: the police helicopter's light on the road and on the car, then two jets low overhead.
import { clip } from './e-common.mjs';
await clip({ name: 'helicopter-and-jets', seconds: 16, time: 'night', seed: +(process.env.SEED ?? 12), road: 'I-405 North', s: +(process.env.S ?? 9000), lane: 2, mph: 178, heat: 5, settle: 9, lanes: [[-99, 2], [4.4, 1], [13.6, 2]], rules: { jets: true, swat: false }, plan: (p, f) => p.evaluate((f) => {
  const g = window.__game, X = g.chase; if (f === 0) { X.jets.next = X.t + 8.6; X.jets.called = false; X.radio.quiet = 0; }
}, f) });
