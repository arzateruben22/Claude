// Run the bar in the real game: from the menu (cash banked, the save, the Rovente's one drive), and from inside Vega & Vinnie's with nothing loading.
//   node tests/bar-game.mjs dist/top-speed-ultra.html menu|venue [folder for pictures]
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url';
const [file, part = 'menu', dir] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage(); p.setDefaultTimeout(60000);
let bad = 0; const errs = [], ok = (c, t, d = '') => { console.log((c ? 'PASS ' : 'FAIL ') + t + (d !== '' ? ': ' + d : '')); if (!c) bad++; }; p.on('pageerror', (e) => errs.push(String(e)));
const shot = (n) => dir && p.screenshot({ path: `${dir}/${part}-${n}.png` });
if (part === 'venue') await p.addInitScript(() => { globalThis.__allStreets = true; });
await p.addInitScript(() => { if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, density: 'light', time: 'sunset', weather: 'clear' })); });
await p.goto(pathToFileURL(file).href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
const t00 = Date.now(), at = (s) => process.env.TIMES && console.log('  ', s, ((Date.now() - t00) / 1000).toFixed(0) + ' s');
const cash = () => p.evaluate(() => Math.floor(window.__game.profile.p.credits)), save = () => p.evaluate(() => JSON.parse(localStorage.getItem('tsu.bar') ?? 'null'));
// a hand on it: put you by the mat with cash on it, as if you had walked there
const serve = () => p.evaluate(() => { const h = window.__game.bar, c = h.bar.counters[0]; c.cash = 1000; h.bar.you.x = c.def.mat[0]; h.bar.you.z = c.def.mat[1]; h.run(0.5, () => ({ x: 0.01, z: 0 })); return h.bar.took; });
if (part === 'menu') {
  ok((await p.textContent('[data-menu-cash]')).replace(/\D/g, '') === String(await cash()), 'the menu says how much cash you have', await p.textContent('[data-menu-cash]')); await shot('home');
  const more = async () => { await p.evaluate(() => [...document.querySelectorAll('button')].find((q) => /^\s*More\s*$/.test(q.textContent))?.click()); await p.waitForSelector('[data-bar-open]'); };
  await more(); await shot('more'); const was = await cash(); await p.evaluate(() => document.querySelector('[data-bar-open]').click()); await p.waitForSelector('.bar-game'); await p.waitForTimeout(1500);
  const drawn = await p.evaluate(async () => { const n = window.__game.frames; await new Promise((r) => setTimeout(r, 1200)); return window.__game.frames - n; }); ok(drawn === 0, 'the menu under it rests', `${drawn} frames`);
  ok(await p.evaluate(() => window.__game.menuMusic.state) !== 'playing', 'the menu music stops for the bar\'s'); await p.mouse.click(200, 700); await p.waitForFunction(() => window.__game.bar.music.state === 'playing', null, { timeout: 20000 }).then(() => ok(true, 'the bar\'s songs play'), () => ok(false, 'the bar\'s songs play'));
  ok(await serve() === 30, 'three in a hundred goes home'); await shot('open'); ok((await p.textContent('.bg-home')).includes('30'), 'and it says so');
  // the last prize, won here
  await p.evaluate(() => { const q = window.__game.bar.bar; q.save.rides = 1; q.save.won = 1; }); await p.waitForSelector('.bg-drive:not([hidden])');
  await p.click('.bg-exit'); await p.waitForFunction(() => !document.querySelector('.bar-game')); ok(await cash() - was === 30, 'Leave banks the cash'); ok((await p.textContent('[data-menu-cash]')).replace(/\D/g, '') === String(await cash()), 'and the menu counts it'); ok((await save())?.till >= 1000, 'the till is kept', (await save())?.till);
  await more(); at('more again'); await shot('more2'); await p.waitForSelector('[data-bar-ride]'); await p.evaluate(() => document.querySelector('[data-bar-open]').click()); await p.waitForSelector('.bg-drive:not([hidden])'); await shot('ride');
  const own = await p.evaluate(() => window.__game.profile.p.car); await p.click('.bg-drive'); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
  ok(await p.evaluate(() => window.__game.carId) === 'rossini-scarlatta' && await p.evaluate(() => window.__game.driving) === 'rossini-scarlatta', 'the drive is in the Rovente'); await p.waitForTimeout(1500); await shot('drive');
  ok(await p.evaluate(() => window.__game.profile.p.car) === own && !await p.evaluate((c) => window.__game.profile.p.vehicles.includes(c), 'rossini-scarlatta'), 'it is lent, not given'); ok((await save()).rides === 0, 'and it is spent');
  await p.evaluate(() => window.__game.quitToMenu()); await p.waitForFunction(() => window.__game.inAttract); ok(await p.evaluate(() => window.__game.driving) === own, 'back on the menu: your own car', own); ok(!await p.evaluate(() => window.__game.takeBarRide()), 'no second drive');
} else {
  await p.evaluate(async () => { const g = window.__game; await g.start('free', 'Anaheim: ' + g.venues[0], null, { explicitStart: true }); }); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
  await p.evaluate((id) => { const g = window.__game; if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); g.placeCar(g.city.graph.links[745].path(), id === 'lot57' ? 58 : 152, 1, 0); g.stream(300); return g.arriveVenue(); }, 'stoppage')
  await p.evaluate(() => window.__game.getOut()); await p.waitForFunction(() => window.__onfoot?.ready, null, { polling: 300 }); await p.waitForTimeout(800);
  await p.evaluate(() => document.getElementById('tonight').click()); await p.waitForSelector('#tonightSheet.on'); await shot('tonight'); const was = await cash();
  const t = await p.evaluate(async () => { const t0 = performance.now(); document.getElementById('tonightBar').click(); const up = !!document.querySelector('.bar-game'); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return { up, ms: Math.round(performance.now() - t0), load: !!document.querySelector('.loadbar,.loading-screen') }; });
  ok(t.up && !t.load, 'it opens where you stand, nothing loads', `${t.ms} ms to its first picture`); await p.waitForTimeout(1000); await serve(); await shot('open');
  // (measured across Leave itself: the venue's own rewards, a passport stamp's cash, come in on their own clock)
  const paid = await p.evaluate(() => { const c = () => window.__game.profile.p.credits, a = c(); document.querySelector('.bg-exit').click(); return [Math.round(c() - a), !document.querySelector('.bar-game')]; }), all = await cash() - was; ok(paid[0] === 30 && paid[1], 'the cash is banked', `${paid[0]} at Leave, ${all} since the sheet`); await p.waitForTimeout(800);
  const f = await p.evaluate(() => window.__onfoot.passport()); ok(!!f && !!await p.$('#onfoot-host'), 'you are back in the room'); await shot('back');
}
ok(!errs.length, 'no page errors', errs.slice(0, 3).join(' | ')); await b.close(); process.exit(bad ? 1 : 0);
