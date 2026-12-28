// node clips/top-speed.mjs: Free Drive, the Rovente from 60 mph with the pedal down; the map steps aside past 100 mph. The traffic was picked with b-search.mjs.
import { run } from './b-run.mjs';
await run({ name: 'top-speed', car: 'rossini-scarlatta', kind: 'top', road: 'I-405 North', m: 27500, seed: 3, L0: 1, ch: [[6.4, 2, 2.4], [10.45, 1, 2.4]], density: 'moderate', seconds: 16 });
