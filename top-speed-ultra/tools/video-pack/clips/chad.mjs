// node clips/chad.mjs: Chad by day at Diamond Boulevard: walking, his face and sunglasses, his diamond watch, then his own emote, the Fan Club.
import { open, footUp, record, wallet, tap } from '../lib.mjs';
import { camAt, setCam, quickDraft, noDraw } from './people-cam.mjs';
export const seconds = 18, WALK = 3.2, EMOTE = 7.1;
export const KEYS = [[0, -4, 3, 1.3, 1.1, 0], [3, 8, 2.1, 1.5, 1.25, 0], [4.5, 14, 0.95, 1.66, 1.6, 0], [5.2, 6, 0.9, 1.66, 1.6, 0], [6.1, 38, 0.62, 1.0, 0.86, 0.3], [7, 44, 0.6, 1.0, 0.86, 0.3], [8, 14, 1.25, 1.65, 1.5, 0], [9.3, 18, 1.25, 1.65, 1.5, 0], [12.6, 100, 3.4, 2.1, 1.2, 0], [15, 138, 3.0, 2.2, 1.25, 0], [18, 152, 2.9, 2.2, 1.25, 0]];
export const START = [-5098.3, -8371];
export async function stage(page) {
  await page.evaluate(([x, z]) => { const o = window.__onfoot; o.hint(false); o.view('third'); o.go(x, z + 12); o.look(0, -3); }, START);
// (the yard's passport stamp comes up and goes; and the guest who comes over to talk has come, been told "not now" and gone back, so that nobody's line lies over the picture)
  await noDraw(page, true);
  await page.evaluate(async (at) => { for (let i = 0; i < 40; i++) await window.__tick(200); const o = window.__onfoot; o.go(at[0], at[1] + 0.8); o.look(180, -3); }, START);
  console.log('visit', await page.evaluate(async () => {
    const cap = () => document.getElementById('caption').classList.contains('on') || document.getElementById('talkPanel').classList.contains('on'); let seen = 0, quiet = 0, i = 0;
    for (; i < 1200 && (!seen || quiet < 126); i++) { await window.__tick(100); if (cap()) { seen++; quiet = 0; if (document.getElementById('talkPanel').classList.contains('on')) document.getElementById('talkClose').click(); } else quiet++; }
    return { seen, quiet, i };
  }));
  await noDraw(page, false);
  await page.evaluate(([x, z]) => { const o = window.__onfoot; o.go(x, z); o.look(0, -3); }, START);
}
export async function step(page, f) {
  await quickDraft(page, f);
  if (f === 0) await page.keyboard.down('KeyW');
  if (f === Math.round(WALK * 60)) await page.keyboard.up('KeyW');
  if (f === Math.round(EMOTE * 60)) await page.evaluate(() => window.__onfoot.fanPress());      // his button with the sunglasses
  await setCam(page, camAt(KEYS, f / 60));
}
if (process.argv[1]?.endsWith('/chad.mjs')) {
  const { browser, page, errors } = await open(undefined, { query: '?venue=lot57', seed: 7, seconds: 40, car: 'rossini-scarlatta', settings: { owner: false, time: 'day', character: 'chad', presentation: 'm', packTest: true, density: 'light' }, store: await wallet() });
  await footUp(page); await page.evaluate(() => window.__det()); await stage(page); await page.keyboard.down('KeyW');
  await record(page, { name: 'chad', seconds: +(process.env.SHORT ?? seconds), warm: 20, warmStep: (p) => setCam(p, camAt(KEYS, 0)), step, crf: 20 });
  console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
}
