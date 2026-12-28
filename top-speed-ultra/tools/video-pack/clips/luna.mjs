// node clips/luna.mjs: Luna by day at Diamond Boulevard: she walks out of the gate towards us, then her face, her hand with the rings, and back.
import { open, footUp, record, wallet } from '../lib.mjs';
import { camAt, setCam, quickDraft } from './people-cam.mjs';
export const seconds = 13, WALK = 4.6;
export const KEYS = [[0, -4, 3.2, 1.2, 1.0, 0], [4.4, 6, 2.1, 1.35, 1.14, 0], [6.1, 14, 0.9, 1.5, 1.46, 0], [7.7, 4, 0.8, 1.5, 1.48, 0], [9, -24, 0.44, 1.08, 0.96, -0.12], [10.4, -10, 0.42, 1.1, 0.97, -0.11], [11.6, 6, 1.1, 1.35, 1.22, 0], [13, 12, 1.6, 1.4, 1.2, 0]];
export const START = [-5103.4, -8340.6];
export async function stage(page) {
  await page.evaluate(([x, z]) => { const o = window.__onfoot; o.hint(false); o.view('third'); o.go(x, z - 4); o.look(0, -3); }, START);
  await page.evaluate(async () => { for (let i = 0; i < 24; i++) await window.__tick(500); });      // (the yard's passport stamp comes up and goes before the picture starts)
  await page.evaluate(([x, z]) => { const o = window.__onfoot; o.go(x, z); o.look(0, -3); }, START);
}
export async function step(page, f, keys = KEYS, walk = WALK) {
  await quickDraft(page, f);
  if (f === 0) await page.keyboard.down('KeyW');
  if (f === Math.round(walk * 60)) await page.keyboard.up('KeyW');
  await setCam(page, camAt(keys, f / 60));
}
if (process.argv[1]?.endsWith('/luna.mjs')) {
  const { browser, page, errors } = await open(undefined, { query: '?venue=lot57', seed: 7, seconds: 30, car: 'rossini-scarlatta', settings: { owner: false, time: 'day', character: 'luna', presentation: 'f', density: 'light' }, store: await wallet(['luna']) });
  await footUp(page); await page.evaluate(() => window.__det());
  await stage(page); await page.keyboard.down('KeyW');
  await record(page, { name: 'luna', seconds, warm: 20, warmStep: (p) => setCam(p, camAt(KEYS, 0)), step });
  console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
}
