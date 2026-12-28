// A person's arms are never built on a driven frame (2026-12-24). They take up to half a second (real-hands.ts, cast-hands.ts), and each place a
// hand can go off the wheel (a wave, the watch, the knee) some hundredths more. This goes down every path that can set who drives and what they
// wear, and writes down what the game was doing at the moment of each cut: the menu, a loading screen, a pause, a held still. Anything else fails.
//   node --experimental-strip-types --no-warnings tests/hands-cover.mjs [dist/top-speed-ultra.html] [--look=retro,ultra] [--without]
// --without: the same with the game's own preparation taken out, to show that the check sees a cut in a drive (it must then find some).
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fresh } from '../src/ultra/rules.ts';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), A = process.argv.slice(2), GAME = path.resolve(A.find((a) => !a.startsWith('--')) ?? process.env.GAME_HTML ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const looks = (A.find((a) => a.startsWith('--look='))?.slice(7) ?? 'retro,ultra').split(','), without = A.includes('--without'), LOOK = { retro: { quality: 'low', style: 'retro' }, ultra: { quality: 'ultra', style: 'standard' } };
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));

const kit = (without) => {
  const g = window.__game, c = g.car, H = window.HC = { at: 'the menu', cuts: [] }, C = c.handCuts;
  // what the player sees at this moment: is anybody driving (or walking)?
  H.under = () => g.attract ? 'the menu' : g.starting ? 'a loading screen' : g.paused ? 'a pause' : g.over ? 'the end card' : g.still || g.swaps ? 'a held still' : g.ctxLost ? 'a lost picture' : g.warming ? 'a warm-up' : '';
  const put = (what, ms) => H.cuts.push({ at: H.at, what, ms: Math.round(ms), who: g.settings.character || 'no character', under: H.under() });
  let n = C.n, building = false; Object.defineProperty(C, 'n', { get: () => n, set: (v) => { n = v; if (!building) put('a place', 0); } });
  const cut = c.buildHands; c.buildHands = function (...a) { const t = performance.now(); building = true; try { return cut.apply(this, a); } finally { building = false; put('the arms', performance.now() - t); } };
  if (without) { c.armsReady = () => {}; c.buildsArms = () => false; }
  H.hold = () => { cancelAnimationFrame(g.raf); g.testHold = true; };
  H.drive = (secs = 1, cruise = 30) => { if (g.paused) throw Error('paused'); for (let t = 0; t < secs; t += 0.25) { g.fastForward(0.25, {}, cruise); g.last = performance.now() - 33; g.lastDrawn = 0; g.frame(performance.now()); cancelAnimationFrame(g.raf); } };
  // each ability's own hand, the moment the player has the wheel
  H.poses = () => { g.setCam('cockpit'); g.camBlend = 1; for (const p of ['push', 'wave', 'watch', 'knee', 'splash']) { c.setPose(p); H.drive(0.75); c.setPose(null); H.drive(0.5); } };
  H.start = async (...a) => { await g.start(...a); H.hold(); };
  H.pick = async (what) => { window.__updateSettings(what); await new Promise((f) => setTimeout(f, 30)); };
  H.wear = (who, item) => { const id = JSON.parse(localStorage.getItem('ocu.store.session')).userId, k = ['oc.wardrobe.v1', `oc.wardrobe.v1.${id}`]; for (const x of k) { localStorage.setItem(x, JSON.stringify({ [who]: { slots: item ? { top: item } : {}, fits: item && who !== 'marcus-bell' ? { top: 'classic' } : {} } })); window.dispatchEvent(new StorageEvent('storage', { key: x })); } };
  H.sleeves = () => c.config.wardrobe?.slots?.top ?? '';
};
const need = (x, say) => { if (!x) throw Error(say); };
// every path. `n`: how many times the arms themselves must be built there (at least), so a path that builds nothing does not pass for one that hides it
const PATHS = [
  ['another person picked on the menu', 1, async () => { await HC.pick({ character: 'marcus-bell' }); }],
  ['another car picked on the menu, and Start at once', 1, async () => { const g = __game; g.chooseOwnerCar('rossini-scarlatta'); g.applyCarChoice(); await HC.start('free', 'I-405 North', null, { explicitStart: true }); }],
  ['the first wave, watch and knee of that drive', 0, async () => HC.poses()],
  ['another person picked in a pause, and Resume at once', 1, async () => { const g = __game; g.setPaused(true); await HC.pick({ character: 'kate-morgan' }); g.setPaused(false); HC.hold(); HC.poses(); }],
  ['the driver before a character is chosen, in a pause', 1, async () => { const g = __game; g.setPaused(true); await HC.pick({ character: '', presentation: 'f', driver: 'ace', skin: 4 }); g.setPaused(false); HC.hold(); HC.poses(); }],
  ['Luna, in a pause', 1, async () => { const g = __game; g.setPaused(true); await HC.pick({ character: 'luna' }); g.setPaused(false); HC.hold(); HC.poses(); }],
  ['Tyrone again, in a pause', 1, async () => { const g = __game; g.setPaused(true); await HC.pick({ character: 'marcus-bell' }); g.setPaused(false); HC.hold(); HC.drive(); }],
  ['an outfit that changes behind the drive (another tab, a sign-in)', 1, async () => { const g = __game; HC.wear('marcus-bell', 'santa_ana_set'); HC.drive(2); const driving = HC.sleeves(); g.setPaused(true); const paused = HC.sleeves(); g.setPaused(false); HC.hold(); HC.poses(); return { driving, paused }; }],
  ['and off again', 1, async () => { const g = __game; HC.wear('marcus-bell', ''); HC.drive(1); g.setPaused(true); g.setPaused(false); HC.hold(); HC.poses(); return { now: HC.sleeves() }; }],
  ['another graphics mode, in a pause', 1, async (to) => { const g = __game; g.testHold = false; g.raf = requestAnimationFrame(g.frame); g.setPaused(true); await HC.pick({ ...to, qualityChosen: true }); await g.warmIdle(); for (let i = 0; i < 600 && g.switching; i++) await new Promise((f) => setTimeout(f, 200)); g.setPaused(false); HC.hold(); HC.poses(); return { drawn: g.settings.quality }; }],
  ['Restart, and the first wave', 0, async () => { await HC.start('survival', 'I-405 North', 'medium'); HC.poses(); }],
  ['the menu, the OC Hypercar, and Start at once', 1, async () => { const g = __game; g.quitToMenu(); await new Promise((f) => setTimeout(f, 300)); g.chooseOwnerCar('oc-hyper'); g.applyCarChoice(); await HC.start('free', 'Anaheim: Harbor Blvd', null, { explicitStart: true }); HC.poses(); }],
  ["out of the car at Vega & Vinnie's and back in, then a wave", 0, async () => {
    const g = __game, on = (o) => { g.testHold = !o; if (o) g.raf = requestAnimationFrame(g.frame); else cancelAnimationFrame(g.raf); }, till = async (f, what) => { for (let i = 0; i < 1500 && !f(); i++) await new Promise((r) => setTimeout(r, 200)); if (!f()) throw Error('never ' + what); };
    if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); const link = g.city.graph.links.filter((l) => l.label === 'Claudina Court').sort((a, b) => b.path().len - a.path().len)[0]; g.placeCar(link.path(), Math.min(link.path().len * 0.6, 40), 0, 0); g.stream(300); g.phys.vx = 0;
    if (!g.arriveVenue()) throw Error('could not park'); on(true); await new Promise((r) => setTimeout(r, 1500)); const out = await g.getOut(); await till(() => window.__onfoot?.ready, 'on foot');
    HC.wear('marcus-bell', 'santa_ana_set'); await new Promise((r) => setTimeout(r, 1500)); await g.drive(); await till(() => !document.getElementById('onfoot-host'), 'back in the car'); await new Promise((r) => setTimeout(r, 1000)); g.setPaused(false); HC.hold(); HC.poses(); const before = HC.sleeves(); g.setPaused(true); const paused = HC.sleeves(); g.setPaused(false); HC.hold(); HC.poses(); return { out, before, paused }; }],
];
let bad = 0, seen = 0;
for (const look of looks) {
  const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }), page = await cx.newPage(); page.setDefaultTimeout(1800000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await cx.addInitScript(([l, s]) => { localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'hands-check', email: '', since: Date.now() })); for (const x of ['oc.ultra.sandbox.v1', 'oc.ultra.sandbox.v1.hands-check']) localStorage.setItem(x, JSON.stringify(l)); localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' })); localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, year: 1990 })); if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify(s)); },
    [{ ...fresh(Date.now() - 60000), owned: ['luna', 'santa_ana_set'] }, { character: 'jas-cruz', presentation: 'f', packTest: true, owner: true, ...LOOK[look], v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', graphicsCheck: 'done', tile: 'free' }]);
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 500 });
  await page.evaluate(kit, without); console.log(`\n${look}${without ? ', without the preparation' : ''}`);
  for (const [name, n, go] of PATHS) {
    let fault = '', got = null; await page.evaluate((x) => { HC.at = x; HC.from = HC.cuts.length; }, name);
    try { got = await page.evaluate(go, look === 'retro' ? LOOK.ultra : LOOK.retro) ?? null;
      if (!without) { if (got?.driving !== undefined) need(got.driving === '' && got.paused === 'santa_ana_set', `the sleeves: ${JSON.stringify(got)}`); if (got?.now !== undefined) need(got.now === '', `the sleeves: ${JSON.stringify(got)}`); if (got?.before !== undefined) need(got.out && got.before === '' && got.paused === 'santa_ana_set', `the walk: ${JSON.stringify(got)}`); }
    } catch (e) { fault = String(e.message ?? e).split('\n')[0]; }
    const cuts = await page.evaluate(() => HC.cuts.slice(HC.from)), arms = cuts.filter((c) => c.what === 'the arms'), open = cuts.filter((c) => !c.under), by = {}; for (const c of cuts) by[c.under || 'NOTHING'] = (by[c.under || 'NOTHING'] ?? 0) + 1;
    if (!fault && arms.length < n) fault = `the arms were built ${arms.length} times, ${n} expected`;
    seen += open.length; bad += open.length + (fault ? 1 : 0);
    console.log(`  ${open.length || fault ? 'FAIL' : 'ok  '}  ${name}: the arms built ${arms.length} times${arms.length ? ` (${arms.map((c) => `${c.who} ${c.ms} ms`).join(', ')})` : ''}, ${cuts.length - arms.length} places; under ${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', ') || 'nothing, none cut'}${fault ? `  <- ${fault}` : ''}`);
  }
  if (errors.length) { bad++; console.log('  FAIL  page errors:', errors.slice(0, 3).join(' | ')); }
  await cx.close();
}
await browser.close();
if (without) { console.log(`\n${seen ? 'PASS' : 'FAIL'}: without the preparation the check finds ${seen} cuts in a drive`); process.exit(seen ? 0 : 1); }
console.log(`\n${bad ? 'FAIL' : 'PASS'} hands-cover: ${seen} cuts in a drive, on ${looks.join(' and ')}`); process.exit(bad ? 1 : 0);
