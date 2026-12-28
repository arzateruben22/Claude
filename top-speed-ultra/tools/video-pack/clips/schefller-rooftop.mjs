// The Schefller's rooftop at dusk, first person: along the lit pool towards the ballpark, then a look over the deck. A script holds the walking keys.
import { record } from '../lib.mjs';
import { inside, keepClean, walk } from './i-walk.mjs';
const seconds = +(process.argv[2] ?? 14);
const { browser, page, errors } = await inside({ seconds, hour: 16.95, at: ['R', -20.9, -101.3], yaw: 128, pitch: -6 });
const clean = keepClean(page);
await record(page, { name: process.env.NAME ?? 'schefller-rooftop', seconds, warm: 40, step: walk([
  { look: [146, -8], hold: 1.6, turn: 1.6 },
  { to: [-20.8, -111], pitch: -7, turn: 1.8, near: 0.5, fast: false },
  { look: [122, 1], hold: 9, turn: 1.3 },
]) });
console.log('drawn again', JSON.stringify(clean)); console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
