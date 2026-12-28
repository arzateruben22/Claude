// the street alone, driven down past each angle: SUB pictures to a frame, FR frames, over a whole number of lane dashes
import { street } from './lib.mjs'; import { ANGLES, setup, W, H } from './cam.mjs'; import { mkdirSync } from 'node:fs';
const [n] = process.argv.slice(2), SUB = 6, FR = 36, MIX = 4, LEN = 43.89, dir = `/tmp/hero/bg/${n}`; mkdirSync(dir, { recursive: true });
const { b, p } = await street({ w: W, h: H }); await p.evaluate(() => { window.__bare = true; }); await setup(p, n, W, H);
for (let i = -1; i < (FR + MIX) * SUB; i++) { const t = Date.now(); await p.evaluate((d) => { const g = window.__game; window.__at(d); g.updateCamera(1); g.frame(window.__L.now); }, ANGLES[n].s + Math.max(0, i) * LEN / FR / SUB); await p.screenshot({ path: `${dir}/${String(Math.max(0, i)).padStart(3, '0')}.jpg`, quality: 90 }); if (i % 40 === 0) console.log(n, i, Date.now() - t, 'ms'); }
await b.close(); console.log('DONE', n);
