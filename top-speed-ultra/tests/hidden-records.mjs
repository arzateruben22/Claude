// A phone may throw a hidden page away with no further word: a run's records (Fastest Minute, Best drift, a chase's score) are filed as
// the page is hidden (Game.holdScores), once, and the run goes on; its end replaces them (never two entries for one run).
//   node tests/hidden-records.mjs [dist/top-speed-ultra.html]
import path from 'node:path';
import { chromium } from 'playwright';
import { servePage } from './serve-page.mjs';
const FILE = path.resolve(process.argv[2] ?? 'dist/top-speed-ultra.html'), site = await servePage(FILE), args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args })), errors = [];
let pass = 0, fail = 0;
const check = async (name, fn) => { try { const n = await fn(); pass++; console.log(`  PASS  ${name}${n ? `: ${n}` : ''}`); } catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message.slice(0, 900)}`); } };
const expect = (c, m) => { if (!c) throw new Error(typeof m === 'string' ? m : JSON.stringify(m)); };
const context = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', qualityChosen: true, v: 6, adaptive: false, graphicsCheck: 'done' }));
    window.__writes = 0; const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/^tsu\.(bests\.v2|runs\.v1|best\.)/.test(k)) window.__writes++; return set.call(this, k, v); };
    let away = false; Object.defineProperty(document, 'hidden', { get: () => away }); Object.defineProperty(document, 'visibilityState', { get: () => (away ? 'hidden' : 'visible') });
    window.__away = (on) => { away = on; document.dispatchEvent(new Event('visibilitychange')); };
  });
  return ctx;
};
const open = async (ctx) => {
  const page = await ctx.newPage(); page.setDefaultTimeout(240000); page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(site.url); await page.waitForFunction(() => window.__game?.net && window.__game.inAttract && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 300 });
  return page;
};
const start = async (page, mode) => {
  await page.evaluate(async (mode) => { const g = window.__game; await g.start(mode, g.settings.start, 'medium'); g.skipIntro?.(); g.setPaused(false); g.floorRule = false; g.bests.forgiveUntil = 1e9; g.pur.spawnT = 1e9; }, mode);
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 300 });
};
// (an empty road: the drive is the same one everywhere and nothing ends it)
const drive = (page, secs, mph) => page.evaluate(([secs, v]) => { const g = window.__game; for (let t = 0; t < secs && !g.over; t += 1) { g.traffic.clear(); g.pur.spawnT = 1e9; g.pur.bust = 0; g.bests.forgiveUntil = 1e9; g.fastForward(1, {}, v); } return { over: g.over, minute: g.bests.minute.best, t: g.time }; }, [secs, mph / 2.236936]);
const slide = (page, points) => page.evaluate((p) => { const d = window.__game.bests.drift; for (let i = 0; i < 100; i++) d.step(0.01, p / 100, 100); d.step(2, 0, 100); return d.best; }, points);      // (one chain of so many points, over)
const hide = (page, on = true) => page.evaluate((on) => window.__away(on), on);
const boards = (page) => page.evaluate(() => { const b = JSON.parse(localStorage.getItem('tsu.bests.v2') || '{}'), r = JSON.parse(localStorage.getItem('tsu.runs.v1') || '{}'); return { minute: (b.minute?.open?.medium ?? []).map((e) => e.v), drift: (b.drift?.open ?? []).map((e) => e.v), unleashed: (b.drift?.unleashed ?? []).map((e) => e.v), runs: (r.survival ?? []).map((e) => e.score), free: (r.free ?? []).length, best: +(localStorage.getItem('tsu.best.survival') ?? 0), miles: JSON.parse(localStorage.getItem('tsu.progress') || '{}').miles, writes: window.__writes }; });
const kill = async (page) => { const ctx = page.context(), dead = new Promise((ok) => page.once('crash', ok)), cdp = await ctx.newCDPSession(page); cdp.send('Page.crash').catch(() => {}); await dead; const next = await open(ctx); await page.close().catch(() => {}); return next; };
const end = async (page) => { await page.evaluate(() => { const g = window.__game; g.setPaused(false); g.endDrive(); }); await page.waitForSelector('.result', { timeout: 60000 }); return page.evaluate(() => document.querySelector('.result').innerText.replace(/\s+/g, ' ')); };
const one = (l) => l.length === 1, near = (a, b) => a >= b && a < b + 60;      // (the page draws on between two steps of the test: a few points more)

const chases = async () => {
  let page = await open(await context()), h, first;
  await check('a chase, the page hidden and then killed: its Fastest Minute, score and miles are there when the game opens again', async () => {
    await start(page, 'survival'); const d = await drive(page, 66, 100); expect(!d.over && d.minute > 90, d); await page.evaluate(() => { window.__game.score = 5000; });
    const before = await boards(page); expect(!before.minute.length && !before.runs.length, before);
    await hide(page); h = await boards(page); expect(one(h.minute) && Math.abs(h.minute[0] - d.minute) < 0.06 && one(h.runs) && near(h.runs[0], 5000) && h.best === h.runs[0] && h.miles > before.miles, { d, h });
    page = await kill(page); const after = await boards(page); first = after.minute[0];
    expect(JSON.stringify({ ...after, writes: 0 }) === JSON.stringify({ ...h, writes: 0 }), { h, after }); return `${after.minute[0]} mph, score ${after.runs[0]}, ${after.miles.toFixed(2)} miles`;
  });
  await check('hidden again and again with nothing driven between: nothing more is written; played on, the same entry is brought up to date', async () => {
    await start(page, 'survival'); await drive(page, 62, 105); await page.evaluate(() => { window.__game.score = 6000; });
    await hide(page); const a = await boards(page); for (let i = 0; i < 20; i++) { await hide(page, false); await hide(page); } const b = await boards(page);
    expect(a.minute.length === 2 && a.runs.length === 2 && a.writes <= 3 && b.writes === a.writes, { a, b });
    await hide(page, false); await page.evaluate(() => window.__game.setPaused(false)); await drive(page, 62, 120); await page.evaluate(() => { window.__game.score = 7000; });
    await hide(page); const c = await boards(page); expect(c.minute.length === 2 && c.minute[0] > a.minute[0] + 10 && c.minute[1] === first && c.runs.length === 2 && near(c.runs[0], 7000) && near(c.runs[1], 5000) && c.best === c.runs[0], { a, c }); return `${a.minute[0]}, then ${c.minute[0]} mph; ${a.writes} writes, then ${c.writes - a.writes}`;
  });
  await check('that run ends as usual: one entry for it, still called a new best against the runs before it', async () => {
    await hide(page, false); await page.evaluate(() => { window.__game.setPaused(false); window.__game.score = 7100; }); const text = await end(page), b = await boards(page);
    expect(b.minute.length === 2 && b.runs.length === 2 && near(b.runs[0], 7100) && near(b.runs[1], 5000) && b.best === b.runs[0], b); expect(/new/i.test(text) && /best/i.test(text), text); return `${b.minute.join(' and ')} mph; "${text.slice(0, 120)}"`;
  });
  await check('hidden, then left by Main menu: its minute stays, once; its score goes, as for every run left without an end', async () => {
    const was = await boards(page); await start(page, 'survival'); await drive(page, 62, 110); await page.evaluate(() => { window.__game.score = 9000; }); await hide(page); const h2 = await boards(page); expect(near(h2.best, 9000) && h2.runs[0] === h2.best, h2);
    await hide(page, false); await page.evaluate(() => window.__game.quitToMenu()); const b = await boards(page); expect(b.minute.length === 3 && b.runs.join() === was.runs.join() && b.best === was.best, { was, b });
  });
  await check('traffic eased by Adaptive quality after it was filed: the minute comes off again; a street chase, a device test: nothing is filed', async () => {
    const was = await boards(page); await start(page, 'survival'); await drive(page, 62, 110); await hide(page); const h3 = await boards(page); expect(h3.minute.length === was.minute.length + 1, h3);
    await page.evaluate(() => { window.__game.bests.eased = true; }); await hide(page, false); await hide(page); const b = await boards(page); expect(b.minute.join() === was.minute.join(), { was, b });
    await hide(page, false); await page.evaluate(() => window.__game.quitToMenu()); await start(page, 'survival'); await drive(page, 62, 110); const w0 = (await boards(page)).writes;
    await page.evaluate(() => { const g = window.__game; g.score = 9500; for (const k of ['streetChase', 'deviceRun']) { const was = g[k]; g[k] = {}; g.holdScores(); g[k] = was; } }); const c = await boards(page); expect(c.writes === w0, { w0, c });
  });
  await check('ten runs on every list already: a run filed as the page was hidden and then left, or beaten down, gives the tenth its place back', async () => {
    await page.evaluate(() => { window.__game.quitToMenu(); const L = [...Array(10)].map((_, i) => 10 - i), e = (v, i) => ({ v, when: i + 1, car: 'rossini-gt', road: 'I-405 North', run: 'survival' });
      localStorage.setItem('tsu.bests.v2', JSON.stringify({ v: 2, minute: { open: { medium: L.map((n, i) => e(100 + n, i)) } }, drift: { open: L.map((n, i) => ({ ...e(n * 1000, i), run: 'free' })) } }));
      localStorage.setItem('tsu.runs.v1', JSON.stringify({ survival: L.map((n, i) => ({ mode: 'survival', score: n * 1000, distance: 1, top: 1, streak: 1, nearMisses: 0, overtakes: 0, collisions: 0, when: i + 1, road: 'I-405 North' })) })); localStorage.setItem('tsu.best.survival', '10000'); });
    const was = await boards(page); await start(page, 'survival'); await drive(page, 62, 120); await page.evaluate(() => { window.__game.score = 5500; });
    await hide(page); await hide(page, false); await page.evaluate(() => { window.__game.score = 6500; }); await hide(page); const h = await boards(page); expect(h.runs.length === 10 && near(h.runs[4], 6500) && h.runs.at(-1) === 2000 && h.minute[0] > 110 && h.minute.at(-1) === 102, h);
    await page.evaluate(() => { window.__game.bests.eased = true; }); await hide(page, false); await page.evaluate(() => window.__game.quitToMenu()); const b = await boards(page); expect(b.runs.join() === was.runs.join() && b.minute.join() === was.minute.join() && b.best === 10000, { was, b });
    await start(page, 'free'); await drive(page, 3, 60); await page.evaluate(() => { const d = window.__game.bests.drift; for (let i = 0; i < 100; i++) d.step(0.01, 55, 100); }); await hide(page); const f = await boards(page); expect(f.drift[5] === 5500 && f.drift.at(-1) === 2000, f);
    await page.evaluate(() => window.__game.crashed()); await slide(page, 500); await hide(page, false); await end(page); const c = await boards(page); expect(c.drift.join() === was.drift.join(), { was, c });
  });
  await check('another tab\'s higher best, saved while this one was hidden, stands', async () => {
    await page.evaluate(() => { window.__game.quitToMenu(); localStorage.setItem('tsu.best.survival', '4000'); }); await start(page, 'survival'); await drive(page, 3, 100); await page.evaluate(() => { window.__game.score = 5000; }); await hide(page); const a = await boards(page); expect(near(a.best, 5000), a);
    await page.evaluate(() => localStorage.setItem('tsu.best.survival', '9000')); await hide(page, false); await page.evaluate(() => { window.__game.setPaused(false); window.__game.score = 6000; }); await end(page); const b = await boards(page); expect(b.best === 9000, b);
  });
  await page.context().close();
};
const drifts = async () => {
  let page = await open(await context());
  await check('Free Drive, hidden and then killed: its Best drift is there when the game opens again; no run is put on the score board', async () => {
    await start(page, 'free'); await drive(page, 3, 60); await slide(page, 4000); await hide(page); page = await kill(page); const b = await boards(page); expect(one(b.drift) && b.drift[0] === 4000 && !b.free, b); return `${b.drift[0]}`;
  });
  await check('hidden in a slide that then crashes, and played on: the lost chain comes off, the run\'s own best stands, once', async () => {
    await start(page, 'free'); await drive(page, 3, 60); await slide(page, 5000); await page.evaluate(() => { const d = window.__game.bests.drift; for (let i = 0; i < 100; i++) d.step(0.01, 90, 100); });
    await hide(page); const a = await boards(page); expect(a.drift.join() === '9000,4000', a);
    await page.evaluate(() => window.__game.crashed()); await hide(page, false); await end(page); const b = await boards(page); expect(b.drift.join() === '5000,4000' && b.free === 1, b);
  });
  await check('the hypercar\'s Unleashed tune: filed on its own board only', async () => {
    await page.evaluate(() => { window.__game.quitToMenu(); window.__updateSettings({ owner: true }); window.__game.profile.pick?.('oc-hyper'); }); const car = await page.evaluate(() => { const g = window.__game; g.profile.p.car = 'oc-hyper'; g.applyCarChoice('free'); return g.carId; });
    await start(page, 'free'); await drive(page, 3, 60); await slide(page, 8000); await hide(page); const b = await boards(page), board = await page.evaluate(() => window.__game.bests.board);
    expect(car === 'oc-hyper' && board === 'unleashed' && b.unleashed.join() === '8000' && b.drift.join() === '5000,4000', { car, board, b });
  });
  await page.context().close();
};
try { await Promise.all([chases(), drifts()]); await check('no page errors', () => expect(!errors.length, errors.slice(0, 3).join(' | '))); } finally { await browser.close(); site.close(); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
