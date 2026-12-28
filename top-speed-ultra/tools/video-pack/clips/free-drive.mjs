// node clips/free-drive.mjs: Free Drive on I-405 North at sunset: from behind, then the seat; 112 to 129 mph, two lane changes. The traffic was picked with b-search.mjs.
import { run } from './b-run.mjs';
await run({ name: 'free-drive', car: 'rossini-gt', kind: 'free', road: 'I-405 North', m: 33000, seed: 8, L0: 2, ch: [[4.05, 3, 2.4], [10.05, 2, 2.4]], density: 'expert', seconds: 18, cams: [[8.5, 'cockpit']] });
