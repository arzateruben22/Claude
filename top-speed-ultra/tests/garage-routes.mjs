// The Garage (owner, 2026-12-27): every way in lands on the right card or colour and Back returns where you came from, the
// OC Vespera is a car in the rotation, no "Ultra collection" page is left, every card and colour wears the badge its own rule
// gives it, trying a colour on writes nothing, and the Vespera goes on and comes off in one place.
//   node tests/garage-routes.mjs [game.html, or a dev server's http address] [out dir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HALO_FLAG } from './each-epic.mjs';
const HALO = HALO_FLAG.__HALO__ === 'true';   // (its card is the first of the Epics, after the Vela E)

const asked = process.argv[2] ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html', game = /^https?:/.test(asked) ? asked : pathToFileURL(path.resolve(asked)).href, out = path.resolve(process.argv[3] ?? 'tests/out/garage-routes');
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const expect = (ok, msg) => { if (!ok) throw Error(msg); };
const is = (a, b, what) => expect(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);
const AURORA_HEX = '#9edee2';   // (rules.ts: the colour Aurora is shown by where a pearl can't be drawn)
let bad = 0, n = 0;
const errors = [];
const only = process.env.ONLY && new RegExp(process.env.ONLY);   // (while repairing: the checks whose names match)
const check = async (name, fn) => { if (only && !only.test(name)) return; n++; const e0 = errors.length; try { const say = (await fn()) ?? ''; expect(errors.length === e0, `page error: ${errors[e0]}`); console.log(`ok   ${name}: ${say}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${String(e?.message ?? e).slice(0, 700)}`); } };
const LEDGER = { version: 1, revision: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, equipped: {}, history: [], pinned: '', milestones: 0, projects: {}, cases: [], reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [] };
async function open({ owned = [], vehicles = null, reduce = false, owner = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(({ owner, ...ledger }) => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 9, qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', character: 'tyrone', tile: 'free', owner }));
    localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ ...ledger, clock: Date.now() - 1000 }));
  }, { ...LEDGER, owned, owner });
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(game);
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
const back = async (p) => { const b = p.locator('[data-ultra-back], .store-panel .nx-back, .garage-back, .back').first(); await b.evaluate((b) => b.click()); await p.waitForTimeout(500); };
const upTo = async (p, look, what) => expect(await p.evaluate((t) => new RegExp(t).test(document.querySelector('.ur')?.textContent ?? ''), look), `${what}: Rewards doesn't show ${look}`);
const saved = (p) => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('tsu.settings')); return JSON.stringify([s.paints, s.wheels, localStorage.getItem('tsu.paint'), JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1')).equipped, window.__game.carId]); });

// the paint the live car on the stage really has on its panels ('' while no live car is built)
const panels = (p) => p.evaluate(() => { const s = window.__game.rv?.stage; return s ? [...new Set(s.car.children.filter((m) => m.name === 'paint' || m.name === 'mirrorPaint').map((m) => m.material.name === 'aurora_wrap' ? 'aurora' : 'paint'))].join() : ''; });
const live = (p) => p.waitForFunction(() => { const r = window.__game.rv; return r?.stage && r.live && r.shown && !r.dirty; }, null, { timeout: 120000 });
// Paint & Wheels for the car you drive, from wherever the check before left the page
const paintPage = async (p) => { await tab(p, 'race'); await tab(p, 'garage'); await press(p, 'Paint & Wheels'); await p.waitForSelector('.style-stage'); };
const words = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
// what a tap leads to, once the page has got there: a busy machine takes longer than half a second to draw it (10 s at most, then it is wrong)
const soon = async (read, want, what) => { const t = Date.now(); let v = await read(); while (JSON.stringify(v) !== JSON.stringify(want) && Date.now() - t < 10000) { await new Promise((r) => setTimeout(r, 200)); v = await read(); } is(v, want, what); };
// Aurora on, then another colour, then Aurora again: the car on the stage wears the one picked
const auroraOffAgain = async (p, other, pic) => {
  const chip = (id) => p.locator(`.gx-tray [data-colour="${id}"]`).evaluate((b) => b.click());
  // (a car seen already this visit rests on its picture: turned round and back, the live car is there, and stays through the colours)
  for (let i = 0; i < 2; i++) { await p.waitForTimeout(400); await p.locator('.car-back').evaluate((b) => b.click()); } await live(p);
  await chip('aurora_wrap'); await p.waitForTimeout(400); await live(p); is(await panels(p), 'aurora', 'Aurora');
  await chip(other); await p.waitForTimeout(400); await live(p); await p.waitForTimeout(900); await p.screenshot({ path: path.join(out, pic), type: 'jpeg', quality: 80 }); is(await panels(p), 'paint', `${other} after Aurora`);
  await chip('aurora_wrap'); await p.waitForTimeout(400); await live(p); is(await panels(p), 'aurora', 'Aurora again');
  await chip(other); await p.waitForTimeout(400); await live(p); is(await panels(p), 'paint', `${other} after that`);   // (as after every other tap: the live car wears it from its next frame on, later than 0.4 s on a busy machine)
};

try {
  const p = await open();
  await check('Race: the car\'s name opens the Garage on the car you drive; a locked car in the row opens on its own card', async () => {
    await p.locator('.mp-carline').click(); await garage(p, { card: 'rossini-gt' }, 'the car\'s name');
    for (const id of ['vela-e', 'rossini-corsa', 'oc-hyper']) { await tab(p, 'race'); await p.locator(`.mp-car[data-car="${id}"]`).evaluate((b) => b.click()); await garage(p, { card: id }, `the locked ${id}`); }
    await tab(p, 'race'); await tab(p, 'garage'); await garage(p, { card: 'rossini-gt' }, 'the tab bar after that');
  });
  // (owner, 2026-12-28: "let's display these in order of rarity": Common, Rare, Epic, Ultra, each rank in the order it had)
  await check('the row goes by rarity, the rarest last; the OC Vespera is a car in the rotation, beside the Tempesta, and no Ultra collection button or page is left', async () => {
    const r = await p.evaluate(() => ({ ids: [...document.querySelectorAll('.car-track > .gcell.car')].map((c) => c.dataset.car), rail: [...document.querySelectorAll('.car-rail [role="tab"]')].map((c) => c.dataset.tabCar), studio: !!document.querySelector('.oc-studio-go, .oc-studio'), words: /Ultra collection/i.test(document.querySelector('.panel.garage').textContent) }));
    is(r.ids, ['rossini-brio', 'rossini-gt', 'vela-e', ...(HALO ? ['oc_halo'] : []), 'rossini-corsa', 'oc_vespera', 'oc-hyper', 'rossini-scarlatta'], 'the cards'); is(r.rail, r.ids, 'the rail');
    expect(!r.studio && !r.words, 'the Ultra collection is still there');
    await press(p, 'Paint & Wheels'); await p.waitForTimeout(300); expect(!(await p.evaluate(() => /Ultra collection/i.test(document.querySelector('.panel.garage').textContent))), 'the Ultra collection is on Paint & Wheels');
    await press(p, 'Cars');
    return r.ids.join(', ');
  });
  await check('the rail, a swipe and the arrow keys move the cards; the header names the card once its own name has gone', async () => {
    await p.locator('[data-tab-car="oc_vespera"]').click(); await garage(p, { card: 'oc_vespera' }, 'a tap on the rail');
    await p.keyboard.press('ArrowRight'); await garage(p, { card: 'oc-hyper' }, 'the right arrow');   // (by rarity since 2026-12-28: the next Epic, this player's standard OC Hypercar)
    await p.keyboard.press('Home'); await garage(p, { card: 'rossini-brio' }, 'Home');
    await p.evaluate(() => { const t = document.querySelector('.car-track'); t.scrollBy({ left: 260, behavior: 'instant' }); }); await p.waitForTimeout(900); await garage(p, { card: 'rossini-gt' }, 'a swipe');
    await p.touchscreen.tap(389, 330); await garage(p, { card: 'vela-e' }, 'a tap on the neighbour\'s edge');   // (the Rare car comes before the Epic OC Halo now)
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
  await check('Aurora tried on and then another colour: the car on the stage is that colour, not Aurora', async () => {
    await paintPage(p); const id = await p.evaluate(() => document.querySelector('.gx-tray .paint-chip:not(.locked):not(.on)').dataset.colour); await auroraOffAgain(p, id, 'after-aurora.jpg'); return id;
  });
  await check('a venue\'s colour to Goals and Back is that colour again', async () => {
    await paintPage(p); const id = await p.evaluate(() => [...document.querySelectorAll('.gx-tray .paint-chip.locked')].map((b) => b.dataset.colour).filter((c) => /^paint-\d+$/.test(c)).at(-1)); await p.locator(`.gx-tray [data-colour="${id}"]`).evaluate((b) => b.click()); await p.waitForTimeout(300);
    is(await words(p, '[data-get]'), 'See venues', 'the button'); await p.locator('[data-get]').evaluate((b) => b.click()); await p.waitForTimeout(600); expect(/Goals and passport/.test(await words(p, '.sheet-body')), 'not on Goals'); await back(p); await garage(p, { color: id }, 'Back from Goals');
    await tab(p, 'race'); await tab(p, 'garage'); await garage(p, { card: 'rossini-gt' }, 'the tab bar after that');
  });
  await check('after a preview from Rewards the Race tab is the Race page, and so it is after a look at another tab', async () => {
    const race = () => p.evaluate(() => [!!document.querySelector('.panel.garage'), !!document.querySelector('.ur'), document.querySelector('.nx-t [aria-current]')?.dataset.tab ?? '']);
    await rewards(p, 'Cases'); await item(p, 'tempesta'); await press(p, 'See it in the Garage'); await garage(p, { card: 'rossini-corsa' }, 'the Tempesta'); await tab(p, 'race'); is(await race(), [false, false, 'race'], 'Race');
    await rewards(p, 'Cases'); await item(p, 'aurora_wrap'); await press(p, 'Preview in Garage'); await garage(p, { color: 'aurora_wrap' }, 'Aurora'); await tab(p, 'driver'); await tab(p, 'garage'); await tab(p, 'race'); is(await race(), [false, false, 'race'], 'Driver, Garage, Race');
    await rewards(p, 'Cases'); await item(p, 'aurora_wrap'); await press(p, 'Preview in Garage'); await garage(p, { color: 'aurora_wrap' }, 'Aurora'); await tab(p, 'garage'); await tab(p, 'race'); is(await race(), [false, false, 'race'], 'Garage, Race');
  });
  await check('Rewards, preview, Get Aurora, Back: the Garage with Aurora still on the car; the same from the Tempesta\'s odds', async () => {
    await rewards(p, 'Cases'); await item(p, 'aurora_wrap'); await press(p, 'Preview in Garage'); await garage(p, { color: 'aurora_wrap' }, 'Aurora'); await p.locator('[data-get]').evaluate((b) => b.click()); await p.waitForTimeout(600);
    expect(/Garage/.test(await words(p, '[data-ultra-back]')), 'Back doesn\'t say Garage'); await back(p); await garage(p, { color: 'aurora_wrap' }, 'Back from Get Aurora');
    await rewards(p, 'Cases'); await item(p, 'tempesta'); await press(p, 'See it in the Garage'); await garage(p, { card: 'rossini-corsa' }, 'the Tempesta'); await p.locator('.gcell[data-car="rossini-corsa"] .car-slot button').first().evaluate((b) => b.click()); await p.waitForTimeout(600); await back(p); await garage(p, { card: 'rossini-corsa' }, 'Back from the odds');
  });
  // (2026-12-27: the live car was up under its picture, unseen, so none of these changed what the player sees: looked at, not asked)
  await paintPage(p);
  await check('the OC Vespera\'s doors open, and the back of the car is shown: the picture itself changes, and changes back', async () => {
    const art = async (sel) => { const c = await p.locator(sel).boundingBox(); return p.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const g = k.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(0, 0, k.width, k.height).data]; }, 'data:image/png;base64,' + (await p.screenshot({ clip: { x: c.x + 10, y: c.y + 70, width: c.width - 20, height: c.height - 120 } })).toString('base64')); };
    const far = (a, b) => { let k = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) k++; return Math.round((k / (a.length / 4)) * 1000) / 10; };
    // (a car seen already this visit rests on its own picture until something is asked of it: nothing built is at rest too)
    const still = () => p.waitForFunction(() => { const g = window.__game, s = g.revealState; return (s.live || !s.built) && !s.playing && !g.rv.dirty; }, null, { timeout: 120000 }), said = [];
    for (const [what, view, sel, btn] of [['doors', 'Cars', '.centred .gx-art', '.centred .car-doors'], ['back', 'Paint & Wheels', '.style-stage .gx-art', '.car-back']]) {
      await press(p, view); await p.waitForTimeout(400); if (what === 'doors') await p.locator('[data-tab-car="oc_vespera"]').click();
      const rest = async (ms = 400) => { await p.waitForTimeout(ms); await still(); await p.waitForTimeout(500); return art(sel); }, turn = () => p.locator(btn).evaluate((b) => b.click());
      const a = await rest(900); await turn(); const b = await rest(); await p.screenshot({ path: path.join(out, `${what}.jpg`), type: 'jpeg', quality: 80 }); await turn(); const c = await rest(); await turn(); const d = await rest(); await turn(); const e = await rest();
      // Like with like: the live car before (c) and after (e) one more turn there and back is the same picture, and so is the turned one (b, d).
      // The picture the car rests on at first (a) is the shipped one, crisper than the live car, so its edges differ a little: far less than a turn does.
      const f = { turned: far(a, b), back: far(b, c), again: far(c, d), live: far(c, e), liveTurned: far(b, d), rest: far(a, c) };
      expect(f.turned > 4 && f.back > 4 && f.again > 4 && f.live < 1.5 && f.liveTurned < 1.5 && f.rest < f.turned / 3, `${what}: ${JSON.stringify(f)}`); said.push(`${what} ${f.turned} % of the picture; the live car there and back ${f.live} %; the picture it rests on against the live car ${f.rest} %`);
    }
    return said.join('; ');
  });
  await check('every car and colour wears its own badge: the cases\' own tiers, and the one rule for the rest', async () => {
    const chips = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.gx-tray [role="radio"]')].map((b) => [b.dataset.colour.replace(/^paint-\d+$/, b.querySelector('b').innerText.replace(/\s+/g, ' ')), b.getAttribute('aria-label').split(', ')[1]])));
    await press(p, 'Cars'); await p.waitForTimeout(300);
    const cars = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.car-track > .gcell.car')].map((c) => [c.dataset.car, [c.querySelector('.gx-tab b').textContent, [...c.classList].find((x) => /^r-/.test(x)).slice(2), !!c.querySelector('.gx-tab img').naturalWidth].join()])));
    // (owner, 2026-12-28: "make rovente ultra and the vespera epic instead")
    is(cars, { 'rossini-brio': 'Common,common,true', 'rossini-gt': 'Common,common,true', 'vela-e': 'Rare,rare,true', ...(HALO ? { oc_halo: 'Epic,epic,true' } : {}), 'rossini-corsa': 'Epic,epic,true', oc_vespera: 'Epic,epic,true', 'oc-hyper': 'Epic,epic,true', 'rossini-scarlatta': 'Ultra,ultra,true' }, 'the cars');
    is([chips['Rossini Red'], chips['Laguna Blue'], chips['paint-founders-solar-flare'], chips.aurora_wrap], ['Common', 'Rare', 'Epic', 'Ultra'], 'the colours');
    await p.locator('.centred .gx-tab').evaluate((b) => b.click()); const g = await p.evaluate(() => document.querySelector('#gx-guide').textContent); expect(['Common', 'Rare', 'Epic', 'Ultra'].every((x) => g.includes(x)) && !/odds|chance|%|guarantee/i.test(g), g);
    await p.screenshot({ path: path.join(out, 'badges.jpg'), type: 'jpeg', quality: 80 }); await press(p, 'Done'); expect(!(await p.locator('#gx-guide').count()), 'the guide stayed');
    return Object.entries(chips).map(([k, v]) => `${k} ${v}`).join(', ');
  });
  await check('owner mode puts on nothing that isn\'t collected: the OC Vespera has no Drive and nothing to wear', async () => {
    await p.evaluate(() => window.__updateSettings({ owner: true })); await tab(p, 'race'); await tab(p, 'garage'); await p.waitForTimeout(400);
    is(await p.evaluate(() => { const c = document.querySelector('.gcell[data-car="oc_vespera"]'), t = document.querySelector('.gcell[data-car="rossini-corsa"]'); return [!!c.querySelector('.drive-car'), c.querySelectorAll('[data-wear]').length, window.__game.bodyOn('rossini-corsa'), !!t.querySelector('.drive-car')]; }), [false, 0, '', true], 'Vespera Drive, wear, body, Tempesta Drive');
  });
  await p.context().close();

  const o = await open({ owned: ['aurora_wrap', 'aurora_shift_set', 'oc_vespera'], vehicles: ['rossini-corsa', 'rossini-brio'], reduce: true });
  await check('Rewards\' preview of the OC Vespera opens on its card; Back is Rewards on it, and on to one of its parts Back is the card again', async () => {
    await rewards(o, 'Projects'); await item(o, 'oc_vespera'); await press(o, 'Preview in Garage'); await garage(o, { card: 'oc_vespera' }, 'the Vespera'); await back(o); await upTo(o, 'OC Vespera', 'Back');
    await press(o, 'Preview in Garage'); await garage(o, { card: 'oc_vespera' }, 'the Vespera again'); await o.locator('.gcell[data-car="oc_vespera"] [data-part="aurora_wrap"]').evaluate((b) => b.click()); await o.waitForTimeout(600); await upTo(o, 'Aurora', 'its part'); await back(o); await garage(o, { card: 'oc_vespera' }, 'Back from its part');
  });
  await check('a colour tried on another car: Back from the Store, Rewards and Goals is that colour on that car', async () => {
    const at = () => o.evaluate(() => [window.__game.carId, document.querySelector('.style-stage').getAttribute('aria-label')]);
    await tab(o, 'race'); await tab(o, 'garage'); await o.locator('[data-tab-car="rossini-brio"]').click(); await o.waitForTimeout(700); await o.locator('.gcell[data-car="rossini-brio"] .row .gx-btn:not(.drive-car)').evaluate((b) => b.click()); await o.waitForSelector('.style-stage');
    const venue = await o.evaluate(() => [...document.querySelectorAll('.gx-tray .paint-chip.locked')].map((b) => b.dataset.colour).filter((c) => /^paint-\d+$/.test(c)).at(-1)), seen = [];
    for (const id of ['paint-founders-solar-flare', venue]) {
      await o.locator(`.gx-tray [data-colour="${id}"]`).evaluate((b) => b.click()); await o.waitForTimeout(400); const a = await at(); expect(a[0] === 'rossini-gt' && / on the Folata$/.test(a[1]), JSON.stringify(a));
      await o.locator('[data-get]').evaluate((b) => b.click()); await o.waitForTimeout(700); await back(o); await garage(o, { color: id }, 'Back'); is(await at(), a, 'the car'); seen.push(a[1]);
    }
    return seen.join(', ');
  });
  await check('yours: the OC Vespera goes on, drives and comes off on its own card, and the header, the rail and the wallet say the same (reduced motion: no sheen, no foil run)', async () => {
    await tab(o, 'race'); await tab(o, 'garage'); await o.locator('[data-tab-car="oc_vespera"]').click(); await o.waitForTimeout(700);
    const st = () => o.evaluate(() => { const c = document.querySelector('.gcell[data-car="oc_vespera"]'); return { worn: [...c.querySelectorAll('[data-wear]')].map((b) => b.getAttribute('aria-checked') ?? b.getAttribute('aria-pressed')), body: JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1')).equipped.body ?? '', car: window.__game.carId, on: window.__game.bodyOn('rossini-corsa'), tick: document.querySelector('.gx-tick')?.closest('[data-tab-car]').dataset.tabCar ?? '', sheen: [...c.querySelectorAll('.gx-sheen')].filter((s) => getComputedStyle(s).display !== 'none' && s.style.transform).length }; });
    const a = await st(); is([a.worn, a.body, a.car], [['true', 'false'], '', 'rossini-gt'], 'before');
    await o.locator('[data-wear]').nth(1).evaluate((b) => b.click()); await o.waitForTimeout(500); await soon(async () => { const b = await st(); return [b.worn, b.body, b.car, b.on, b.sheen]; }, [['false', 'true'], 'oc_vespera', 'rossini-gt', 'oc_vespera', 0], 'put on');
    await o.locator('.gcell[data-car="oc_vespera"] .drive-car').evaluate((b) => b.click()); await o.waitForTimeout(600); await soon(async () => { const c = await st(); return [c.car, c.on, c.tick]; }, ['rossini-corsa', 'oc_vespera', 'oc_vespera'], 'Drive');
    await o.screenshot({ path: path.join(out, 'vespera-worn.jpg'), type: 'jpeg', quality: 80 });
    expect(/In Free Drive your Tempesta wears.*In Pursuit the Tempesta drives in its own body/s.test((await words(o, '.gcell[data-car="oc_vespera"]')).replace(/Rossini /g, '')), 'the card doesn\'t say that Pursuit drives the plain Tempesta');
    await o.locator('[data-wear]').nth(0).evaluate((b) => b.click()); await o.waitForTimeout(500); await soon(async () => { const d = await st(); return [d.worn, d.body, d.car, d.tick]; }, [['true', 'false'], '', 'rossini-corsa', 'rossini-corsa'], 'taken off');
  });
  await check('yours: Aurora from Rewards is worn at a tap, and another paint takes it off again', async () => {
    await paintPage(o); const eq = () => o.evaluate(() => [document.querySelector('.style-stage').dataset.colour, document.querySelector('.style-stage').dataset.worn, JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1')).equipped.paint ?? '']);
    await o.locator('.gx-tray [data-colour="aurora_wrap"]').evaluate((b) => b.click()); await o.waitForTimeout(500); await soon(eq, ['aurora_wrap', '1', 'aurora_wrap'], 'on');
    const other = o.locator('.gx-tray .paint-chip:not(.locked):not(.on)').first(), id = await other.getAttribute('data-colour'); await other.evaluate((b) => b.click()); await o.waitForTimeout(500); await soon(eq, [id, '1', ''], 'off');
    await auroraOffAgain(o, id, 'after-aurora-worn.jpg');
  });
  await check('Race shows the car you drive in the Aurora it wears: the street, its card\'s dot and its picture; the other cars keep their paint', async () => {
    const home = async () => { await tab(o, 'race'); await o.waitForTimeout(500); return o.evaluate(() => ({ street: document.querySelector('.nx-ride').style.getPropertyValue('--paint'), dots: Object.fromEntries([...document.querySelectorAll('.mp-car')].map((c) => [c.dataset.car, c.querySelector('.sw').style.background])), car: window.__game.carId })); };
    const put = async (id) => { await paintPage(o); await o.locator(`.gx-tray [data-colour="${id}"]`).evaluate((b) => b.click()); await o.waitForTimeout(500); };
    const a = await home(), id = await (async () => { await paintPage(o); return o.evaluate(() => document.querySelector('.style-stage').dataset.colour); })(); await put('aurora_wrap');
    const b = await home(); await o.waitForTimeout(6000); await o.screenshot({ path: path.join(out, 'race-aurora.jpg'), type: 'jpeg', quality: 80 });
    const pearl = AURORA_HEX.toLowerCase(), rgb = `rgb(${[1, 3, 5].map((i) => parseInt(pearl.slice(i, i + 2), 16)).join(', ')})`;
    is([b.street, b.dots], [pearl, { ...a.dots, [b.car]: rgb }], 'with Aurora'); await put(id); is(await home(), a, 'without it again');
    return `${b.car} ${a.street} to ${b.street}`;
  });
  await check('over a paused drive the Garage\'s Drive is for the next drive: the car on the road stays after Resume, and changes with Restart and on the menu', async () => {
    const road = () => o.evaluate(() => { const g = window.__game; return [g.driving, g.car.config.car]; }), on = async (id, what) => is(await road(), [id, id], what);
    const playing = () => o.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loading-screen') && !document.querySelector('.pause-resume'), null, { timeout: 300000, polling: 250 });
    const pause = async () => { await o.evaluate(() => window.__game.setPaused(true)); await o.waitForSelector('.pause-resume'); };
    const pick = async (id) => {
      await o.locator('.pause-tiles button', { hasText: 'Store' }).evaluate((b) => b.click()); await o.locator('.ur-enter').evaluate((b) => b.click()); await o.waitForTimeout(400); await o.locator('.ur nav button').filter({ hasText: 'Cases' }).evaluate((b) => b.click()); await o.waitForTimeout(250); await item(o, 'tempesta'); await press(o, 'See it in the Garage'); await garage(o, { card: 'rossini-corsa' }, 'the Tempesta from Pause');
      await o.locator(`[data-tab-car="${id}"]`).click(); await o.waitForTimeout(900); await o.locator('.gcell.centred .drive-car').evaluate((b) => b.click()); await o.waitForTimeout(500);
      const w = [await words(o, '.gcell.centred .row .driving'), await words(o, '.gx-mini-head span')]; await o.screenshot({ path: path.join(out, `paused-${id}.jpg`), type: 'jpeg', quality: 80 });
      for (let i = 0; i < 6 && !(await o.locator('.pause-resume').count()); i++) await back(o); await o.waitForSelector('.pause-resume'); return w;
    };
    const was = await o.evaluate(() => window.__game.carId); await tab(o, 'race'); await o.locator('.mp-go .go').evaluate((b) => b.click()); await playing(); await on(was, 'the start'); await pause();
    const other = was === 'rossini-brio' ? 'rossini-gt' : 'rossini-brio', w = await pick(other); await on(was, 'picked over the drive'); is(w, ['For your next drive', 'For your next drive'], 'the card');
    await o.locator('.pause-resume').click(); await playing(); await o.waitForTimeout(400); await on(was, 'after Resume'); is(await o.evaluate(() => window.__game.carId), other, 'the car picked');
    await pause(); await press(o, 'Restart'); await o.waitForFunction((id) => window.__game.driving === id, other, { timeout: 60000 }).catch(() => {}); await playing(); await on(other, 'after Restart');
    await pause(); await pick(was); await on(other, 'picked again'); await press(o, 'End drive'); await press(o, 'Main menu'); await o.waitForFunction(() => window.__game.inAttract, null, { timeout: 60000 }); await o.waitForTimeout(400); await on(was, 'on the menu');
    return `${was} on the road, ${other} picked`;
  });
  await o.context().close();

  const w = await open({ owned: ['aurora_wrap', 'aurora_shift_set', 'oc_vespera'], reduce: true, owner: true });
  await check('owner mode lends the Tempesta: a collected OC Vespera goes on and drives; without owner mode it needs the Tempesta as before', async () => {
    const st = () => w.evaluate(() => { const c = document.querySelector('.gcell[data-car="oc_vespera"]'), g = window.__game; return { needs: /Needs the/.test(c.textContent), wear: [...c.querySelectorAll('[data-wear]')].map((b) => b.getAttribute('aria-pressed')).join(), drive: !!c.querySelector('.drive-car'), body: g.bodyOn('rossini-corsa'), road: [g.driving, g.car.custom ?? ''], save: g.profile.p.vehicles.includes('rossini-corsa') }; });
    await tab(w, 'garage'); await w.locator('[data-tab-car="oc_vespera"]').click(); await w.waitForTimeout(700); is(await st(), { needs: false, wear: 'true,false', drive: true, body: '', road: ['rossini-gt', ''], save: false }, 'before');
    await w.locator('.gcell[data-car="oc_vespera"] .drive-car').evaluate((b) => b.click()); await w.waitForTimeout(700); is(await st(), { needs: false, wear: 'false,true', drive: false, body: 'oc_vespera', road: ['rossini-corsa', 'oc_vespera'], save: false }, 'Drive'); await w.screenshot({ path: path.join(out, 'owner-vespera.jpg'), type: 'jpeg', quality: 80 });
    // Rewards' page for it says the same as the card: it comes off there, and asks for the Tempesta only without owner mode
    const said = async () => { await rewards(w, 'Projects'); await item(w, 'oc_vespera'); return w.locator('.ur').evaluate((u) => ({ needs: /needs the Tempesta/.test(u.textContent), main: u.querySelector('.ur-main')?.textContent ?? '' })); };
    is(await said(), { needs: false, main: 'Remove' }, 'Rewards, owner mode');
    await w.evaluate(() => window.__updateSettings({ owner: false })); await tab(w, 'race'); await tab(w, 'garage'); await w.waitForTimeout(400); is(await st(), { needs: true, wear: '', drive: false, body: '', road: ['rossini-gt', ''], save: false }, 'owner mode off');
    is(await said(), { needs: true, main: '' }, 'Rewards, owner mode off');
  });
} finally { await browser.close(); }
console.log(bad ? `${bad} of ${n} checks failed` : `all ${n} checks passed`);
process.exit(bad ? 1 : 0);
