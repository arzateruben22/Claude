// Cops & Robbers with a real thumb (Chromium's touch input at 390 x 844), the holes the fresh-eyes review of 2026-12-22 found:
// a thumb slid from SPLASH to GAS when the round ends must not leave the gas on; the computer's car stops for the
// result card; AGAIN keeps a held GAS; Restart in a round starts that round again in place; the Robber's HUD says where
// the Cop is; the first round says to drive, then to splash. Pictures into $OUT if set.
//   node tests/cops-robbers-touch.mjs [game.html]
import path from 'node:path';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
const OUT = process.env.OUT, GAME = path.resolve(process.argv[2] ?? 'dist/top-speed-ultra.html');
const { page, ctx, errors } = await open({ game: GAME, dpr: 1, init: () => { window.__copsOpen = true; }, settings: { quality: 'low', style: 'standard' } });
page.setDefaultTimeout(60000);
let bad = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const mid = async (q, id = 1) => { const b = await page.locator(q).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, id }; };
const S = () => page.evaluate(() => { const g = window.__game, t = g.tag, u = t?.bot.unit, p = g.phys;
  return { v: p.vx, t: t?.rules.t, first: t?.first, line: t?.line, said: g.tagNotices.slice(), result: !!t?.result, bot: u && { v: u.v, v0: u.v0, d: Math.hypot(u.x - p.x, u.z - p.z) }, reds: g.city?.traffic.runReds, gas: g.input.touch.gas, splash: g.input.touch.splash, sirens: g.audio.sirens, city: !!g.city, holder: t?.rules.holder }; });
try {
  await page.evaluate(() => localStorage.removeItem('oc.tag.taught.v1'));
  await page.locator('.tag-cell > [role="radio"]').tap();
  await page.waitForFunction(() => window.__game.tagState() && document.querySelector('.tag-splash'), null, { polling: 100 });
  // the first round's lines: drive first; how to splash once the gold car is in reach
  const a = await S();
  check(/Hold GAS: catch the gold car/.test(a.said[0]) && a.said.length === 1, `first line: "${a.said[0]}"`);
  await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 60 && g.tagNotices.length < 2; i++) { const q = g.tag.bot.unit; g.placeCar(q.path, Math.max(4, q.s - 18), q.path.laneOf(q.d), q.v); g.fastForward(0.25, { throttle: 0.3 }); } });
  const b = await S(); check(/Tap SPLASH: 3 splashes pop the bag/.test(b.said[1] ?? ''), `in reach: "${b.said[1]}"`);

  // SPLASH, slid to GAS, the round ends with the thumb down, then up: nothing keeps driving
  const s = await mid('.tag-splash'), gas = await mid('.pedal.gas');
  await touch('touchStart', [s]); await page.waitForTimeout(150); await touch('touchMove', [gas]); await page.waitForTimeout(250);
  const slid = await S(); check(slid.gas && !slid.splash, 'slid from SPLASH to GAS: on the gas');
  // (the computer as Cop, 25 m behind you and moving, so its stop is a stop)
  await page.evaluate(() => { const g = window.__game; g.tag.rules.holder = 0; g.tag.bot.setRole('cop'); g.tag.bot.hold = 0; g.tag.rules.t = 89.4; g.tag.manual = 70; });
  await page.waitForFunction(() => window.__game.tag?.result, null, { polling: 50 }); await page.waitForTimeout(300);
  const c = await S(); await touch('touchEnd', []); await page.waitForTimeout(300);
  const d = await S(); check(!d.gas && !d.splash, `the round over, the thumb lifted: gas ${d.gas}, splash ${d.splash}`);
  // (the software renderer runs slower than the clock: until its car has stopped, or 20 s)
  await page.waitForFunction(() => { const u = window.__game.tag?.bot.unit; return !u || u.v < 0.5; }, null, { polling: 200, timeout: 20000 }).catch(() => {}); const e = await S();
  check(e.v <= c.v + 1, `your car does not speed up on its own (${c.v.toFixed(1)} then ${e.v.toFixed(1)} m/s)`);
  check(e.result && (!e.bot || (e.bot.v0 === 0 && e.bot.v < 0.5)) && !e.reds, `the computer's car has stopped for the card (${e.bot ? e.bot.v.toFixed(1) + ' m/s' : 'off the street'})`);
  if (OUT) await page.screenshot({ path: path.join(OUT, 'touch-result.png') });

  // a thumb on GAS through AGAIN
  await page.evaluate(() => { window.__game.tag.result.left = 8; });
  const g2 = { ...(await mid('.pedal.gas')), id: 2 };
  await touch('touchStart', [g2]); await page.waitForTimeout(200);
  check((await S()).gas, 'a thumb on GAS under the card drives');
  await page.evaluate(() => document.querySelector('[data-tag-again]').click());
  await page.waitForFunction(() => window.__game.tag && !window.__game.tag.result, null, { polling: 50 });
  const f = await S(); check(f.gas, 'AGAIN with a thumb on GAS: still on the gas'); await touch('touchEnd', []);
  await page.waitForTimeout(150); check(!(await S()).gas, 'and off it when the thumb lifts');

  // the Robber sees where the Cop is; its siren
  await page.evaluate(() => { const g = window.__game; g.endTag(); g.tagFirst = 0; const at = g.city.graph.locate(-5480, -8780, Math.PI); g.placeCar(at.path, at.s, 0, 0); g.startTag(); });
  const s0 = (await S()).sirens;
  const hud = await page.evaluate(async () => { const g = window.__game, sirens = g.audio.sirens; let to = null; for (let i = 0; i < 60; i++) { g.fastForward(0.5, { brake: 1 }); if (g.tagState().role !== 'robber') break; to = g.tagState().rivalAt; if (to && to.metres < 60 && g.audio.sirens > sirens) break; }   // (it sets off after its start delay)
    g.sendHud(); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); const q = document.querySelector('[data-tag-rival]');
    return { role: g.tagState().role, m: to?.metres, text: q?.textContent, title: q?.getAttribute('title'), drop: document.querySelector('[data-tag-drop]')?.textContent, had: !!g.tag.rules.drop, wide: document.querySelector('.tag-row').scrollWidth <= document.querySelector('.tag-row').clientWidth }; });
  check(hud.role === 'robber' && /Cop \d+ m/.test(hud.text) && hud.title === 'The Cop' && hud.wide, `the Robber's HUD: "${hud.text}"`);
  check(!hud.had || /Cash drop/.test(hud.drop ?? ''), `and the cash drop on its own line: "${hud.drop}"`);
  check((await S()).sirens > s0, 'the Cop\'s siren is heard as it closes');
  if (OUT) { await page.screenshot({ path: path.join(OUT, 'touch-robber-390.png') }); await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, 'touch-robber-844.png') }); await page.setViewportSize({ width: 390, height: 844 }); }

  // Pause > Restart in a round: that round again, in place
  const before = await page.evaluate(() => { const g = window.__game; g.fastForward(1, {}); g.setPaused(true); return { x: g.phys.x, z: g.phys.z, first: g.tag.first }; });
  const pause = page.locator('.panel.paused'); await pause.waitFor({ state: 'attached' });   // (this harness hides the pause panel for its pictures)
  const title = await pause.locator('.eyebrow').first().textContent();
  await pause.evaluate((e) => [...e.querySelectorAll('button')].find((b) => b.textContent === 'Restart').click()); await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const g = window.__game; return { x: g.phys.x, z: g.phys.z, first: g.tag?.first, t: g.tag?.rules.t, paused: g.paused, load: !!document.querySelector('.loadbar,.loading-screen') }; });
  check(/Cops & Robbers/i.test(title) && r.first === before.first && r.t < 2 && !r.paused && !r.load && Math.hypot(r.x - before.x, r.z - before.z) < 20, `"${title}" paused; Restart: the round again from the same street, no loading (${r.t?.toFixed(1)} s in)`);
  check(errors.length === 0, `page errors: ${errors.length}${errors.length ? ' ' + errors[0] : ''}`);
} catch (err) { console.log(String(err.stack)); bad++; } finally { await close(); }
console.log(bad ? `${bad} FAILED` : 'PASS'); process.exit(bad ? 1 : 0);
