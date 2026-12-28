// The Garage (owner, 2026-12-27): every way in lands on the right card or colour and Back returns where you came from, the
// OC Vespera is a car in the rotation, no "Ultra collection" page is left, every card and colour wears the badge its own rule
// gives it, trying a colour on writes nothing, and the Vespera goes on and comes off in one place.
//   node tests/garage-routes.mjs [game.html] [out dir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const game = path.resolve(process.argv[2] ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html'), out = path.resolve(process.argv[3] ?? 'tests/out/garage-routes');
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const expect = (ok, msg) => { if (!ok) throw Error(msg); };
const is = (a, b, what) => expect(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);
let bad = 0, n = 0;
const errors = [];
const check = async (name, fn) => { n++; const e0 = errors.length; try { const say = (await fn()) ?? ''; expect(errors.length === e0, `page error: ${errors[e0]}`); console.log(`ok   ${name}: ${say}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${String(e?.message ?? e).slice(0, 700)}`); } };
const LEDGER = { version: 1, revision: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, equipped: {}, history: [], pinned: '', milestones: 0, projects: {}, cases: [], reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [] };
async function open({ owned = [], vehicles = null, reduce = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await ctx.addInitScript((ledger) => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 9, qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', character: 'tyrone' }));
    localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ ...ledger, clock: Date.now() - 1000 }));
  }, { ...LEDGER, owned });
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(game).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.nx-t [data-tab]') && !document.querySelector('.loading-screen'), null, { timeout: 600000, polling: 250 });
  if (vehicles) await page.evaluate((v) => { const p = window.__game.profile; p.p.vehicles.push(...v); p.save(); }, vehicles);
  return page;
}
const tab = async (p, t) => { await p.locator(`.nx-t [data-tab="${t}"]`).click(); await p.waitForTimeout(350); };
const press = (p, name) => p.getByRole('button', { name, exact: true }).first().evaluate((b) => b.click());
// where the Garage is: the card in the middle, or the colour on the paint stage
const garage = async (p, want, what) => {
  await p.waitForSelector('.panel.garage'); await p.waitForTimeout(500);
  const got = await p.evaluate(() => { const s = document.querySelector('.style-stage'), c = document.querySelector('.car-track > .gcell.car.centred'); return s ? { color: s.dataset.colour } : { card: c?.dataset.car }; });
  is(got, want, what);
};
const item = async (p, id) => { await p.locator(`[data-look="${id}"]`).first().evaluate((b) => b.click()); await p.waitForTimeout(250); };
const rewards = async (p, sub) => { await tab(p, 'rewards'); await p.locator('.ur nav button').filter({ hasText: sub }).evaluate((b) => b.click()); await p.waitForTimeout(250); };
// one Back: the page's own (Rewards and the Store have theirs in their header)
const back = async (p) => { const b = p.locator('[data-ultra-back], .store-panel .nx-back, .back').first(); await b.evaluate((b) => b.click()); await p.waitForTimeout(500); };
const upTo = async (p, look, what) => expect(await p.evaluate((t) => new RegExp(t).test(document.querySelector('.ur')?.textContent ?? ''), look), `${what}: Rewards doesn't show ${look}`);
const saved = (p) => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('tsu.settings')); return JSON.stringify([s.paints, s.wheels, localStorage.getItem('tsu.paint'), JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1')).equipped, window.__game.carId]); });

try {
  const p = await open();
  await check('Race: the car\'s name opens the Garage on the car you drive; a locked car in the row opens on its own card', async () => {
    await p.locator('.mp-carline').click(); await garage(p, { card: 'rossini-gt' }, 'the car\'s name');
    for (const id of ['vela-e', 'rossini-corsa', 'oc-hyper']) { await tab(p, 'race'); await p.locator(`.mp-car[data-car="${id}"]`).evaluate((b) => b.click()); await garage(p, { card: id }, `the locked ${id}`); }
    await tab(p, 'race'); await tab(p, 'garage'); await garage(p, { card: 'rossini-gt' }, 'the tab bar after that');
  });
  await check('the OC Vespera is a car in the rotation, beside the Tempesta, and no Ultra collection button or page is left', async () => {
    const r = await p.evaluate(() => ({ ids: [...document.querySelectorAll('.car-track > .gcell.car')].map((c) => c.dataset.car), rail: [...document.querySelectorAll('.car-rail [role="tab"]')].map((c) => c.dataset.tabCar), studio: !!document.querySelector('.oc-studio-go, .oc-studio'), words: /Ultra collection/i.test(document.querySelector('.panel.garage').textContent) }));
    is(r.ids, ['rossini-brio', 'rossini-gt', 'vela-e', 'rossini-corsa', 'oc_vespera', 'rossini-scarlatta', 'oc-hyper'], 'the cards'); is(r.rail, r.ids, 'the rail');
    expect(!r.studio && !r.words, 'the Ultra collection is still there');
    await press(p, 'Paint & Wheels'); await p.waitForTimeout(300); expect(!(await p.evaluate(() => /Ultra collection/i.test(document.querySelector('.panel.garage').textContent))), 'the Ultra collection is on Paint & Wheels');
    await press(p, 'Cars');
    return r.ids.join(', ');
  });
  await check('the rail, a swipe and the arrow keys move the cards; the header names the card once its own name has gone', async () => {
    await p.locator('[data-tab-car="oc_vespera"]').click(); await garage(p, { card: 'oc_vespera' }, 'a tap on the rail');
    await p.keyboard.press('ArrowRight'); await garage(p, { card: 'rossini-scarlatta' }, 'the right arrow'); await p.keyboard.press('Home'); await garage(p, { card: 'rossini-brio' }, 'Home');
    await p.evaluate(() => { const t = document.querySelector('.car-track'); t.scrollBy({ left: 260, behavior: 'instant' }); }); await p.waitForTimeout(900); await garage(p, { card: 'rossini-gt' }, 'a swipe');
    await p.touchscreen.tap(389, 330); await garage(p, { card: 'vela-e' }, 'a tap on the neighbour\'s edge');
    const scroll = (y) => p.evaluate((y) => document.querySelector('.sheet-scroll').scrollTo({ top: y, behavior: 'instant' }), y);
    await p.locator('[data-tab-car="oc_vespera"]').click(); await p.waitForTimeout(900);
    const head = () => p.evaluate(() => [document.querySelector('#gx-head').dataset.passed, document.querySelector('.gx-mini-head b').textContent, document.querySelector('.gx-mini-head span').textContent]);
    is((await head())[0], '0', 'at the top'); await scroll(400); await p.waitForTimeout(400); is(await head(), ['1', 'OC Vespera', 'Not yours yet'], 'scrolled'); await scroll(0);
  });
  await check('Rewards\' preview of Aurora opens Paint & Wheels with it on the car, only tried on; Back is Rewards on Aurora', async () => {
    const s0 = await saved(p); await rewards(p, 'Cases'); await item(p, 'aurora_wrap'); await press(p, 'Preview in Garage'); await garage(p, { color: 'aurora_wrap' }, 'Aurora');
    const t = await p.evaluate(() => document.querySelector('.style-stage').textContent); expect(/Aurora/.test(t) && /Trying it on/.test(t) && /Not yours yet/.test(t) && /Ultra/.test(t), t); is(await saved(p), s0, 'trying it on wrote to the save');
    await p.screenshot({ path: path.join(out, 'aurora-from-rewards.jpg'), type: 'jpeg', quality: 80 });
    await back(p); await upTo(p, 'Aurora', 'Back'); is(await saved(p), s0, 'after Back');
  });
  await check('Rewards\' Tempesta opens on its card; Back is Rewards on it', async () => {
    await rewards(p, 'Cases'); await item(p, 'tempesta'); await press(p, 'See it in the Garage'); await garage(p, { card: 'rossini-corsa' }, 'the Tempesta'); await back(p); await upTo(p, 'It comes only from After Hours Cases', 'Back');
  });
  await check('from a card to Rewards and Back is the same card: each of the Vespera\'s two parts, its button, the Tempesta\'s odds', async () => {
    await tab(p, 'garage');
    for (const [card, sel, words] of [['oc_vespera', '[data-part="aurora_wrap"]', 'Aurora'], ['oc_vespera', '[data-part="aurora_shift_set"]', 'Black Crown'], ['oc_vespera', '.gx-btn.fill', 'After Hours Case'], ['rossini-corsa', '.car-slot button', 'Tempesta']]) {
      await p.locator(`[data-tab-car="${card}"]`).click(); await p.waitForTimeout(700); await p.locator(`.gcell[data-car="${card}"] ${sel}`).first().evaluate((b) => b.click()); await p.waitForTimeout(600);
      await upTo(p, words, `${card} ${sel}`); await back(p); await garage(p, { card }, `Back from ${sel}`);
    }
    await tab(p, 'race'); await tab(p, 'garage'); await garage(p, { card: 'rossini-gt' }, 'the tab bar after that');
  });
  await check('a locked colour is tried on, says how to get it and one tap goes there; Back is that colour again; leaving puts the worn one back', async () => {
    const s0 = await saved(p); await press(p, 'Paint & Wheels'); await p.waitForSelector('.style-stage'); const worn = await p.evaluate(() => document.querySelector('.style-stage').dataset.colour), seen = [];
    for (const [id, how, go, there] of [['paint-founders-solar-flare', /Founders package/, 'See the package', /Founders package/i], ['aurora_wrap', /\d gems, .*\d Style Credits or After Hours Cases/, 'Get Aurora', /Aurora/]]) {
      await p.locator(`.gx-tray [data-colour="${id}"]`).evaluate((b) => b.click()); await p.waitForTimeout(400);
      const r = await p.evaluate(() => ({ colour: document.querySelector('.style-stage').dataset.colour, worn: document.querySelector('.style-stage').dataset.worn, get: document.querySelector('.gx-get').textContent, btn: document.querySelector('[data-get]').textContent }));
      expect(r.colour === id && r.worn === '0' && /Not yours yet/.test(r.get) && how.test(r.get) && r.btn === go, JSON.stringify(r)); is(await saved(p), s0, `trying ${id} wrote to the save`); seen.push(r.get);
      await p.locator('[data-get]').evaluate((b) => b.click()); await p.waitForTimeout(700); expect(there.test(await p.evaluate(() => [...document.querySelectorAll('.store-panel, .ur')].map((x) => x.textContent).join(' '))), `${id}: not there`); await back(p); await garage(p, { color: id }, `Back from ${id}`);
    }
    await tab(p, 'race'); await tab(p, 'garage'); await press(p, 'Paint & Wheels'); await garage(p, { color: worn }, 'after leaving'); is(await saved(p), s0, 'after leaving');
    return seen.join(' / ');
  });
  // (2026-12-27: the live car was up under its picture, unseen, so none of these changed what the player sees: looked at, not asked)
  await check('the OC Vespera\'s doors open, and the back of the car is shown: the picture itself changes, and changes back', async () => {
    const art = async (sel) => { const c = await p.locator(sel).boundingBox(); return p.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const g = k.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(0, 0, k.width, k.height).data]; }, 'data:image/png;base64,' + (await p.screenshot({ clip: { x: c.x + 10, y: c.y + 70, width: c.width - 20, height: c.height - 120 } })).toString('base64')); };
    const far = (a, b) => { let k = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) k++; return Math.round((k / (a.length / 4)) * 1000) / 10; };
    // (a car seen already this visit rests on its own picture until something is asked of it: nothing built is at rest too)
    const still = () => p.waitForFunction(() => { const g = window.__game, s = g.revealState; return (s.live || !s.built) && !s.playing && !g.rv.dirty; }, null, { timeout: 120000 }), said = [];
    for (const [what, view, sel, btn] of [['doors', 'Cars', '.centred .gx-art', '.centred .car-doors'], ['back', 'Paint & Wheels', '.style-stage .gx-art', '.car-back']]) {
      await press(p, view); await p.waitForTimeout(400); if (what === 'doors') await p.locator('[data-tab-car="oc_vespera"]').click();
      await p.waitForTimeout(900); await still(); await p.waitForTimeout(500); const a = await art(sel);
      await p.locator(btn).evaluate((b) => b.click()); await p.waitForTimeout(400); await still(); await p.waitForTimeout(500); const b = await art(sel); await p.screenshot({ path: path.join(out, `${what}.jpg`), type: 'jpeg', quality: 80 });
      await p.locator(btn).evaluate((b) => b.click()); await p.waitForTimeout(400); await still(); await p.waitForTimeout(500); const c = await art(sel);
      // (the picture it rested on is the shipped one, crisper than the live car: their edges differ a little, 6 % here at 1x)
      expect(far(a, b) > 4 && far(b, c) > 4 && far(a, c) < far(a, b) / 3, `${what}: ${far(a, b)} % of the picture changed, ${far(a, c)} % after going back`); said.push(`${what} ${far(a, b)} % of the picture, ${far(a, c)} % once back`);
    }
    return said.join('; ');
  });
  await check('every car and colour wears its own badge: the cases\' own tiers, and the one rule for the rest', async () => {
    const chips = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.gx-tray [role="radio"]')].map((b) => [b.dataset.colour.replace(/^paint-\d+$/, b.querySelector('b').innerText.replace(/\s+/g, ' ')), b.getAttribute('aria-label').split(', ')[1]])));
    await press(p, 'Cars'); await p.waitForTimeout(300);
    const cars = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.car-track > .gcell.car')].map((c) => [c.dataset.car, [c.querySelector('.gx-tab b').textContent, [...c.classList].find((x) => /^r-/.test(x)).slice(2), !!c.querySelector('.gx-tab img').naturalWidth].join()])));
    is(cars, { 'rossini-brio': 'Common,common,true', 'rossini-gt': 'Common,common,true', 'vela-e': 'Rare,rare,true', 'rossini-corsa': 'Epic,epic,true', oc_vespera: 'Ultra,ultra,true', 'rossini-scarlatta': 'Epic,epic,true', 'oc-hyper': 'Epic,epic,true' }, 'the cars');
    is([chips['Rossini Red'], chips['Marina Teal'], chips['paint-founders-solar-flare'], chips.aurora_wrap], ['Common', 'Rare', 'Epic', 'Ultra'], 'the colours');
    await p.locator('.centred .gx-tab').evaluate((b) => b.click()); const g = await p.evaluate(() => document.querySelector('#gx-guide').textContent); expect(['Common', 'Rare', 'Epic', 'Ultra'].every((x) => g.includes(x)) && !/odds|chance|%|guarantee/i.test(g), g);
    await p.screenshot({ path: path.join(out, 'badges.jpg'), type: 'jpeg', quality: 80 }); await press(p, 'Done'); expect(!(await p.locator('#gx-guide').count()), 'the guide stayed');
    return Object.entries(chips).map(([k, v]) => `${k} ${v}`).join(', ');
  });
  await p.context().close();

  const o = await open({ owned: ['aurora_wrap', 'aurora_shift_set', 'oc_vespera'], vehicles: ['rossini-corsa'], reduce: true });
  await check('Rewards\' preview of the OC Vespera opens on its card; Back is Rewards on it', async () => {
    await rewards(o, 'Projects'); await item(o, 'oc_vespera'); await press(o, 'Preview in Garage'); await garage(o, { card: 'oc_vespera' }, 'the Vespera'); await back(o); await upTo(o, 'OC Vespera', 'Back');
  });
  await check('yours: the OC Vespera goes on, drives and comes off on its own card, and the header, the rail and the wallet say the same (reduced motion: no sheen, no foil run)', async () => {
    await tab(o, 'garage'); await o.locator('[data-tab-car="oc_vespera"]').click(); await o.waitForTimeout(700);
    const st = () => o.evaluate(() => { const c = document.querySelector('.gcell[data-car="oc_vespera"]'); return { worn: [...c.querySelectorAll('[data-wear]')].map((b) => b.getAttribute('aria-checked') ?? b.getAttribute('aria-pressed')), body: JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1')).equipped.body ?? '', car: window.__game.carId, on: window.__game.bodyOn('rossini-corsa'), tick: document.querySelector('.gx-tick')?.closest('[data-tab-car]').dataset.tabCar ?? '', sheen: [...c.querySelectorAll('.gx-sheen')].filter((s) => getComputedStyle(s).display !== 'none' && s.style.transform).length }; });
    const a = await st(); is([a.worn, a.body, a.car], [['true', 'false'], '', 'rossini-gt'], 'before');
    await o.locator('[data-wear]').nth(1).evaluate((b) => b.click()); await o.waitForTimeout(500); const b = await st(); is([b.worn, b.body, b.car, b.on, b.sheen], [['false', 'true'], 'oc_vespera', 'rossini-gt', 'oc_vespera', 0], 'put on');
    await o.locator('.gcell[data-car="oc_vespera"] .drive-car').evaluate((b) => b.click()); await o.waitForTimeout(600); const c = await st(); is([c.car, c.on, c.tick], ['rossini-corsa', 'oc_vespera', 'oc_vespera'], 'Drive');
    await o.screenshot({ path: path.join(out, 'vespera-worn.jpg'), type: 'jpeg', quality: 80 });
    await o.locator('[data-wear]').nth(0).evaluate((b) => b.click()); await o.waitForTimeout(500); const d = await st(); is([d.worn, d.body, d.car, d.tick], [['true', 'false'], '', 'rossini-corsa', 'rossini-corsa'], 'taken off');
  });
  await check('yours: Aurora from Rewards is worn at a tap, and another paint takes it off again', async () => {
    await press(o, 'Paint & Wheels'); await o.waitForSelector('.style-stage'); const eq = () => o.evaluate(() => [document.querySelector('.style-stage').dataset.colour, document.querySelector('.style-stage').dataset.worn, JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1')).equipped.paint ?? '']);
    await o.locator('.gx-tray [data-colour="aurora_wrap"]').evaluate((b) => b.click()); await o.waitForTimeout(500); is(await eq(), ['aurora_wrap', '1', 'aurora_wrap'], 'on');
    const other = o.locator('.gx-tray .paint-chip:not(.locked):not(.on)').first(), id = await other.getAttribute('data-colour'); await other.evaluate((b) => b.click()); await o.waitForTimeout(500); is(await eq(), [id, '1', ''], 'off');
  });
} finally { await browser.close(); }
console.log(bad ? `${bad} of ${n} checks failed` : `all ${n} checks passed`);
process.exit(bad ? 1 : 0);
