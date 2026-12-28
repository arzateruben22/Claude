// Cops & Robbers when the phone drops the 3D picture (src/game/Game.ts "a lost WebGL context"): while the menu's card makes
// the seat ready, and in the middle of a round. The round must wait, paused, and go on from the same second.
//   node tests/cops-robbers-loss.mjs [game.html]
import path from 'node:path';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
const { page, errors } = await open({ game: path.resolve(process.argv[2] ?? 'dist/top-speed-ultra.html'), dpr: 1, init: () => { window.__copsOpen = true; }, settings: { quality: 'low', style: 'standard' } });
page.setDefaultTimeout(90000);
let bad = 0; const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const lose = () => page.evaluate(async () => { const g = window.__game, x = g.renderer.getContext().getExtension('WEBGL_lose_context'), n = g.contextRestores; x.loseContext(); await new Promise((r) => setTimeout(r, 400)); const during = { stage: g.stage, t: g.tag?.rules.t }; await new Promise((r) => setTimeout(r, 600)); during.held = g.tag?.rules.t === during.t; x.restoreContext(); while (g.contextRestores === n) await new Promise((r) => setTimeout(r, 50)); return during; });
const on = async () => { const b = page.locator('[aria-label="Graphics reset"] button'); await page.waitForTimeout(500); if (await b.count()) await b.click(); await page.evaluate(() => { const g = window.__game; if (g.isPaused) g.setPaused(false); }); };
try {
  await page.evaluate(() => { window.__bars = 0; }); await page.locator('.tag-cell > [role="radio"]').tap(); await page.waitForTimeout(150);
  await lose(); await page.waitForFunction(() => window.__game.tagState(), null, { polling: 100 }); await on();
  await page.waitForFunction(() => document.querySelector('.tag-splash'), null, { polling: 100 });
  const a = await page.evaluate(() => ({ stage: window.__game.stage, menu: !!document.querySelector('.overlay.menu'), cam: window.__game.cam }));
  check(a.stage === 'playing' && !a.menu && a.cam === 'cockpit', `lost while the seat was made ready: a round from the seat (${a.stage})`);
  await page.waitForTimeout(800);
  const d = await lose(); check(d.stage === 'paused' && d.held, `lost mid-round: the round waits (${d.stage}, ${d.t?.toFixed(1)} s)`);
  await on(); await page.waitForTimeout(2500);
  const b = await page.evaluate(() => ({ stage: window.__game.stage, t: window.__game.tag?.rules.t, key: !!document.querySelector('.tag-splash'), n: window.__game.tag?.paint.launched[0] }));
  check(b.stage === 'playing' && b.key && b.t > d.t && b.t < d.t + 6, `and goes on from there (${b.t?.toFixed(1)} s)`);
  await page.locator('.tag-splash').tap(); await page.waitForTimeout(900);
  check(await page.evaluate((n) => window.__game.tag.paint.launched[0] > n, b.n), 'SPLASH answers');
  check(!errors.filter((e) => !/context/i.test(String(e))).length, `page errors: ${errors.length}`);
} catch (e) { bad++; console.log(String(e.stack)); } finally { await close(); }
console.log(bad ? `${bad} FAILED` : 'PASS'); process.exit(bad ? 1 : 0);
