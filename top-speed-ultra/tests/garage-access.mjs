// The Garage's look and reach (two reviews of 2026-12-27): on the upright phone one card at a time is there for a screen reader and the
// Tab key, a filter tapped far down the page shows its colours, a colour scrolled to is never under the pinned card, the arrow
// keys walk the colours and choose none, a card doesn't grow under the thumb, and at six sizes nothing is cut; on its side a
// phone shows the whole window of the car and its Drive button on arrival. One page load, about a minute.
//   node tests/garage-access.mjs [game.html or http address] [out dir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const at = process.argv[2] ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html', url = /^https?:/.test(at) ? at : pathToFileURL(path.resolve(at)).href;
const out = path.resolve(process.argv[3] ?? 'tests/out/garage-access'); mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const expect = (ok, msg) => { if (!ok) throw Error(msg); };
let bad = 0, n = 0;
const errors = [];
const check = async (name, fn) => { n++; const e0 = errors.length; try { const say = (await fn()) ?? ''; expect(errors.length === e0, `page error: ${errors[e0]}`); console.log(`ok   ${name}: ${say}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${String(e?.message ?? e).slice(0, 900)}`); } };

const LEDGER = { version: 1, revision: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, owned: ['aurora_wrap', 'aurora_shift_set', 'oc_vespera'], equipped: {}, history: [], pinned: '', milestones: 0, projects: {}, cases: [], reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [] };
const ctx = await browser.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
await ctx.addInitScript((ledger) => {
  if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
  localStorage.setItem('tsu.founderReveal', '1');
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', owner: true, character: 'tyrone' }));
  localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ ...ledger, clock: Date.now() - 1000 }));
}, LEDGER);
const p = await ctx.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', (e) => errors.push(e.message));
// (the owner's marked test build, with the two studies at the end of the rail: a dev server's page doesn't carry the mark)
if (/^http/.test(url)) await p.route((u) => u.pathname === '/', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replace('<div id="root">', '<div id="root" data-build="owner-test">') }); });
await p.goto(url + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.nx-t [data-tab]') && !document.querySelector('.loadbar, .loading-screen'), null, { timeout: 300000, polling: 200 });
await p.evaluate(() => { const g = window.__game.profile; g.p.vehicles.push('rossini-corsa'); g.save(); });
const cdp = await ctx.newCDPSession(p);
const wait = (ms) => p.waitForTimeout(ms);
const page = (y) => p.evaluate((y) => { const s = document.querySelector('.sheet-scroll'); if (y !== undefined) s.scrollTo({ top: y, behavior: 'instant' }); return { top: s.scrollTop, all: s.scrollHeight, seen: s.clientHeight }; }, y);
const car = async (id, ms = 900) => { await p.evaluate((id) => document.querySelector(`[data-tab-car="${id}"]`).click(), id); await p.waitForFunction((id) => { const c = document.querySelector('.car-track > .centred'), t = c?.parentElement.getBoundingClientRect(), b = c?.getBoundingClientRect(); return c?.dataset.car === id && Math.abs(b.left + b.right - t.left - t.right) < 3; }, id); await wait(ms); };
const view = async (name) => { await p.locator('.seg[aria-label="Garage"]').getByRole('button', { name, exact: true }).click(); await wait(500); };
const cards = async () => (await cdp.send('Accessibility.getFullAXTree')).nodes.filter((x) => !x.ignored && x.role?.value === 'tabpanel').map((x) => x.name.value);
const focus = () => p.evaluate(() => { const a = document.activeElement; return { card: a.closest('.car-track > .gcell')?.dataset.car ?? null, in: !!a.closest('#gx'), colour: a.dataset?.colour ?? null, group: a.closest('[role="radiogroup"]')?.className ?? null, text: (a.getAttribute('aria-label') ?? a.textContent).slice(0, 40) }; });
const saved = () => p.evaluate(() => localStorage.getItem('tsu.settings') + localStorage.getItem('oc.ultra.sandbox.v1'));

await p.locator('.nx-t [data-tab="garage"]').click(); await p.waitForSelector('.car-track > .centred'); await wait(800);

await check('a card keeps its height while its pictures come in', async () => {
  const said = [];
  for (const id of ['oc-hyper', 'oc_vespera']) {
    await car(id); await page(0);
    const read = () => p.evaluate(() => { const s = document.querySelector('.sheet-scroll'); return { all: s.scrollHeight, caps: [...document.querySelectorAll('.centred :is(.gx-cap, .gx-h, .gx-tricap)')].map((c) => Math.round(c.getBoundingClientRect().top + s.scrollTop)), lazy: [...document.querySelectorAll('.centred img[loading="lazy"]')].map((i) => [Math.round(i.getBoundingClientRect().height), i.complete && i.naturalWidth > 0]) }; });
    const a = await read(); for (let y = 0; y < a.all; y += 250) { await page(y); await wait(120); } await wait(300);
    const b = await read(); await page(0);
    expect(b.lazy.length > 0 && b.lazy.every((x) => x[1] && x[0] > 40), `${id}: a picture didn't come: ${JSON.stringify(b.lazy)}`);
    expect(a.all === b.all && JSON.stringify(a.caps) === JSON.stringify(b.caps), `${id} moved: ${a.all} to ${b.all}, ${a.caps} to ${b.caps}`);
    said.push(`${id} ${a.all} px, ${b.lazy.length} pictures (${a.lazy.filter((x) => !x[1]).length} not there at first)`);
  }
  return said.join('; ');
});

await check('one card is there for a screen reader and the Tab key, the one in the middle', async () => {
  const said = [];
  for (const id of ['oc-hyper', 'rossini-gt', 'oc_vespera']) {
    await car(id);
    const tree = await cards(); expect(tree.length === 1, `${id}: ${tree.length} cards in the accessibility tree: ${tree.join(' | ')}`);
    await p.evaluate((id) => document.querySelector(`[data-tab-car="${id}"]`).focus(), id);
    const stops = []; for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); const f = await focus(); if (!f.card) { expect(stops.length > 0, `${id}: the Tab key left the rail for "${f.text}"`); break; } expect(f.card === id, `${id}: the Tab key went to ${f.card} ("${f.text}")`); stops.push(f.text); }
    const now = await p.evaluate(() => document.querySelector('.car-track > .centred').dataset.car); expect(now === id, `the Tab key moved the cards to ${now}`);
    said.push(`${tree[0]}: ${stops.length} stops`);
  }
  // a tap on a neighbour's edge still goes to it
  // (the row goes by rarity since 2026-12-28, so the card after the Vela E is whichever Epic is first: the neighbour is read, not named)
  await car('vela-e'); const b = await p.evaluate(() => { const n = document.querySelector('.car-track > .centred + .gcell'), r = n.getBoundingClientRect(); return [r.left + 6, r.top + 150, n.dataset.car]; });
  expect(b[2] && b[2] !== 'vela-e', `no card after the Vela E: ${b[2]}`);
  await p.touchscreen.tap(b[0], b[1]); await p.waitForFunction((id) => document.querySelector('.car-track > .centred').dataset.car === id, b[2]);
  return said.join('; ') + '; a tap on the next card\'s edge goes to it';
});

await check('the rail: the chosen car in its middle as far as the row goes, and every word in its box', async () => {
  const said = [];
  for (const id of ['oc_vespera', 'oc-hyper']) for (const how of ['tapped', 'opened on']) {
    await car(id);
    if (how === 'opened on') { await p.evaluate(() => document.querySelector('.centred .drive-car')?.click()); await wait(300); await p.locator('.nx-t [data-tab="race"]').click(); await wait(500); await p.locator('.nx-t [data-tab="garage"]').click(); await p.waitForSelector('.car-track > .centred'); await wait(300); }
    const r = await p.evaluate(() => { const r = document.querySelector('.gx-rail'), t = r.querySelector('[aria-selected="true"]'), a = r.getBoundingClientRect(), b = t.getBoundingClientRect(); return { car: t.dataset.tabCar, off: Math.round((b.left + b.right - a.left - a.right) / 2), left: r.scrollLeft, max: r.scrollWidth - r.clientWidth }; });
    expect(r.car === id && (Math.abs(r.off) <= 2 || (r.off > 0 && r.left >= r.max - 1) || (r.off < 0 && r.left <= 1)), `${how} ${id}: ${JSON.stringify(r)}`); said.push(`${how} ${id} ${r.off} px off the middle${Math.abs(r.off) > 2 ? ' (the row ends)' : ''}`);
  }
  const words = await p.evaluate(() => [...document.querySelectorAll('.gx-rail button > span > b')].map((b) => { const g = document.createRange(); g.selectNodeContents(b); const t = g.getBoundingClientRect(), s = b.parentElement.getBoundingClientRect(); return [b.textContent, Math.round(t.left - s.left), Math.round(s.right - t.right)]; }));
  expect(words.every((w) => w[1] >= 3 && w[2] >= 3), `a word is wider than its box: ${JSON.stringify(words)}`);
  return `${said.join('; ')}; ${words.map((w) => w.join(' ')).join(', ') || 'no words in this build'}`;
});

await check('turning the phone keeps the car that was in the middle there', async () => {
  const bad = [];
  for (const id of ['oc_vespera', 'oc-hyper']) { await car(id, 700);
    for (const [w, h] of [[852, 393], [393, 739]]) { await p.setViewportSize({ width: w, height: h }); await wait(900);
      const got = await p.evaluate(() => { const c = document.querySelector('.car-track > .centred'), b = c.getBoundingClientRect(), t = document.querySelector('.car-track').getBoundingClientRect(); return [c.dataset.car, Math.round(Math.abs(b.x + b.width / 2 - t.x - t.width / 2))]; });
      if (got[0] !== id || got[1] > 2) bad.push(`${id} at ${w}: ${got.join(', ')} px off`); } }
  expect(!bad.length, bad.join('; '));
});
await check('what the badges mean: the Garage behind it is out of reach, and closing gives the badge its focus back', async () => {
  await p.evaluate(() => document.querySelector('.centred .gx-tab').focus()); await p.keyboard.press('Enter'); await p.waitForSelector('#gx-guide');
  const tree = await cards(); expect(tree.length === 0, `cards behind the guide: ${tree.join(' | ')}`);
  const seen = []; for (let i = 0; i < 9; i++) { await p.keyboard.press('Tab'); const f = await focus(); expect(!f.in, `the Tab key reached "${f.text}" behind the guide`); seen.push(f.text); }
  await p.evaluate(() => document.querySelector('#gx-guide').focus()); await p.keyboard.press('Escape'); await p.waitForSelector('#gx-guide', { state: 'detached' });
  const f = await focus(); expect(/What the badges mean/.test(f.text), `the focus went to "${f.text}"`);
  return `Tab goes ${[...new Set(seen)].join(', ')}`;
});

await car('oc-hyper'); await view('Paint & Wheels');
const tray = () => p.evaluate(() => { const pin = document.querySelector('.gx-pin').getBoundingClientRect().bottom, foot = document.querySelector('.nx-t').getBoundingClientRect().top, c = [...document.querySelectorAll('.gx-chip')].map((x) => x.getBoundingClientRect()), top = c[0].top; return { all: c.length, first: c.filter((b) => Math.abs(b.top - top) < 2).length, seen: c.filter((b) => b.top >= pin - 1 && b.bottom <= foot).length, gap: Math.round(top - pin), top: Math.round(document.querySelector('.sheet-scroll').scrollTop) }; });

await check('a filter tapped after scrolling shows its colours from the first row', async () => {
  const said = [];
  for (const y of [175, 300, 9999]) for (const k of [3, 2, 1]) {
    if (k === 1) await p.locator('.gx-filter button:nth-child(2)').tap();   // (back to All from a shorter tray)
    await page(y); await wait(80); const from = (await page()).top; await p.locator(`.gx-filter button:nth-child(${k})`).tap(); await wait(120);
    const t = await tray(); expect(t.gap >= 0 && t.gap < 40 && t.seen >= Math.min(t.all, 10), `filter ${k} from ${Math.round(from)}: ${JSON.stringify(t)}`); said.push(`${Math.round(from)}>${t.top}: ${t.seen}/${t.all}`);
    if (k !== 1) await p.locator('.gx-filter button:nth-child(1)').tap();
  }
  const names = await p.evaluate(() => [...document.querySelectorAll('.gx-filter button')].map((b) => b.getAttribute('aria-label'))); expect(names.every((x) => /^(All|Mine|Collection), \d+ colours?$/.test(x)), names.join(' | '));
  return said.join(', ') + `; read as "${names.join('", "')}"`;
});

await check('a colour or a wheel scrolled to is clear of the pinned card and the tab bar', async () => {
  const r = await p.evaluate(() => { const s = document.querySelector('.sheet-scroll'), pin = document.querySelector('.gx-pin'), foot = document.querySelector('.nx-t').getBoundingClientRect().top, bad = []; let n = 0;
    for (const from of [0, 1e4]) for (const block of ['nearest', 'start', 'end']) for (const c of document.querySelectorAll('.gx-chip, .wheel-chip')) { s.scrollTo({ top: from, behavior: 'instant' }); c.scrollIntoView({ block, behavior: 'instant' }); n++; const b = c.getBoundingClientRect(), top = pin.getBoundingClientRect().bottom, m = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (b.top < top - 1 || b.bottom > foot + 1 || !c.contains(m)) bad.push(`${c.textContent.slice(0, 16)} ${block} from ${from}: ${Math.round(b.top)} to ${Math.round(b.bottom)}, pinned to ${Math.round(top)}, bar at ${Math.round(foot)}`); }
    s.scrollTo({ top: 0, behavior: 'instant' }); return { n, bad }; });
  expect(r.bad.length === 0, `${r.bad.length} of ${r.n}: ${r.bad.slice(0, 4).join('; ')}`); return `${r.n} scrolls`;
});

await check('the arrow keys walk the colours and the wheels, one Tab stop each, and choose nothing', async () => {
  const before = await saved(), ids = await p.evaluate(() => [...document.querySelectorAll('.gx-chip')].map((c) => c.dataset.colour));
  const stops = await p.evaluate(() => ['.gx-tray', '.gx-wheels'].map((q) => document.querySelectorAll(`${q} [role="radio"][tabindex="0"]`).length)); expect(stops.every((s) => s === 1), `Tab stops: ${stops}`);
  await p.locator('.gx-filter button').last().focus(); await p.keyboard.press('Tab');
  const worn = await p.evaluate(() => document.querySelector('.gx-chip[aria-checked="true"]').dataset.colour); let i = ids.indexOf(worn); expect((await focus()).colour === worn, `Tab went to ${JSON.stringify(await focus())}`);
  for (const [key, to] of [['ArrowRight', () => i + 1], ['ArrowDown', () => i + 5], ['ArrowLeft', () => i - 1], ['ArrowUp', () => i - 5], ['End', () => ids.length - 1], ['ArrowRight', () => ids.length - 1], ['Home', () => 0]]) { await p.keyboard.press(key); i = Math.max(0, Math.min(ids.length - 1, to())); const f = await focus(); expect(f.colour === ids[i], `${key}: ${f.colour}, not ${ids[i]}`); }
  await p.keyboard.press('Tab'); expect(/gx-wheels/.test((await focus()).group ?? ''), `Tab from the colours went to ${JSON.stringify(await focus())}`);
  const w = (await focus()).text; await p.keyboard.press('ArrowRight'); const w2 = (await focus()).text; expect(w !== w2 && await p.evaluate(() => document.activeElement.getAttribute('aria-checked') === 'false'), `the wheels: ${w} to ${w2}`);
  expect(await saved() === before, 'a key that only moves changed what is saved');
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Home'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await wait(200);
  const now = await p.evaluate(() => document.querySelector('.style-stage').dataset); expect(now.colour === ids[1] && now.worn === '1', `Enter chose ${JSON.stringify({ ...now })}, not ${ids[1]}`);
  await p.evaluate((id) => document.querySelector(`.gx-chip[data-colour="${id}"]`).click(), worn);
  return `${ids.length} colours; Enter wears one`;
});

await check('every colour wears its badge, Common the quiet one', async () => {
  const r = await p.evaluate(() => [...document.querySelectorAll('.gx-chip')].map((c) => { const i = c.querySelector('.gx-pip'); return { r: /r-(\w+)/.exec(c.className)[1], w: i?.getBoundingClientRect().width ?? 0, up: !!i?.naturalWidth }; }));
  expect(r.every((x) => x.up && (x.r === 'common' ? x.w > 14 && x.w < 24 : x.w >= 25)), JSON.stringify(r)); return r.map((x) => x.r[0]).join('');
});

// what is cut, too small or off the page in the view that is open
const audit = () => p.evaluate(() => {
  const gx = document.querySelector('#gx'), mid = gx.querySelector('.car-track > .centred'), bad = [], W = innerWidth;
  for (const e of [...gx.querySelectorAll('*'), ...document.querySelectorAll('#gx-head *')]) {
    if (e.closest('.gcell.car') && !mid?.contains(e)) continue;
    if (e.closest('.gx-said, .gx-msg, .car-count, .pg-sr, details:not([open]) > :not(summary), .chip > i, [aria-hidden="true"].gx-mini-head')) continue;
    const b = e.getBoundingClientRect(), cs = getComputedStyle(e); if (!b.width || !b.height || cs.visibility === 'hidden') continue;
    if (e.matches('button') && (b.width < 43.5 || b.height < 43.5)) bad.push(`small button "${(e.getAttribute('aria-label') ?? e.textContent).slice(0, 24)}" ${Math.round(b.width)} x ${Math.round(b.height)}`);
    if (![...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue;
    const word = e.textContent.trim().slice(0, 30), px = parseFloat(cs.fontSize) * (e.namespaceURI.includes('svg') ? e.getScreenCTM().a : 1); if (px < 11.95) bad.push(`"${word}" is ${px.toFixed(1)} px`);
    // (its own words only: the words in a child are that child's, measured when its turn comes, and a line may end in words for a screen reader alone)
    const own = [...e.childNodes].filter((x) => x.nodeType === 3 && x.textContent.trim()).map((x) => { const g = document.createRange(); g.selectNodeContents(x); return g.getBoundingClientRect(); });
    const t = { left: Math.min(...own.map((r) => r.left)), right: Math.max(...own.map((r) => r.right)), top: Math.min(...own.map((r) => r.top)), bottom: Math.max(...own.map((r) => r.bottom)) }, rail = e.closest('.gx-rail');
    if (!rail && (t.left < -1 || t.right > W + 1)) bad.push(`"${word}" is off the page`);
    let rolls = false;   // (inside a box that scrolls: what is below its edge is reached by scrolling)
    for (let a = e; a && a !== gx.parentElement; a = a.parentElement) { const c = getComputedStyle(a), q = a.getBoundingClientRect(); if (rail && a === rail) break;
      const x = c.overflowX !== 'visible' || a.matches('.fe-cap, button'), y = !rolls && (c.overflowY === 'hidden' || a.matches('.fe-cap')); rolls ||= c.overflowY === 'auto'; if (a.matches('.car-track')) break;
      if ((x && (t.left < q.left - 1.5 || t.right > q.right + 1.5)) || (y && (t.top < q.top - 3 || t.bottom > q.bottom + 3))) { bad.push(`"${word}" is cut by ${a.className || a.tagName} (${[t.left - q.left, q.right - t.right, t.top - q.top, q.bottom - t.bottom].map(Math.round)})`); break; } }
  }
  const h = document.querySelector('#gx-head'), s = h.querySelector('.seg')?.getBoundingClientRect(); if (s) for (const e of h.querySelectorAll('h2, .chip')) { const b = e.getBoundingClientRect(); if (Math.max(b.right, ...[...e.querySelectorAll('span')].map((x) => x.getBoundingClientRect().right)) > s.left) bad.push('the header\'s name runs under the switch'); }
  return bad;
});
for (const [w, h] of [[393, 739], [375, 667], [430, 932], [852, 393], [667, 375], [1440, 900]]) await check(`${w} x ${h}: nothing cut, nothing too small${h < 500 ? ', the whole car and its Drive in view on arrival' : w === 393 || w === 430 ? ', each Drive above the tab bar on arrival' : w === 375 ? ', the OC Vespera\'s Drive above the tab bar on arrival' : ''}`, async () => {
  await p.setViewportSize({ width: w, height: h }); await wait(400); const bad = [], said = [];
  await view('Cars'); await page(0);
  for (const id of ['oc-hyper', 'oc_vespera', 'rossini-gt']) {
    await car(id, 250); await page(0); bad.push(...(await audit()).map((x) => `${id}: ${x}`));
    const v = await p.evaluate(() => {
      const c = document.querySelector('.car-track > .centred'), r = (q) => { const b = c.querySelector(q)?.getBoundingClientRect(); return b && [b.left, b.top, b.right, b.bottom].map(Math.round); };
      const act = c.querySelector('.gx-act :is(.drive-car, em.driving)'), b = act?.getBoundingClientRect(), hit = b && document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2), info = c.querySelector('.car-info').getBoundingClientRect(), tab = c.querySelector('.gx-tab > span').getBoundingClientRect();
      return { art: r('.gx-art'), pic: r('.car-live, .car-under, .car-still'), card: r('.gx-in'), act: b && [b.top, b.bottom].map(Math.round), hit: !!act && !!hit && (act.contains(hit) || hit.contains(act)), clear: info.top >= tab.bottom - 1, h: innerHeight, bar: Math.round(document.querySelector('.nx-t').getBoundingClientRect().top) }; });
    if (w > 600 && !v.clear) bad.push(`${id}: the badge plate stands over the facts`);
    if (h < 500) {
      // (the car itself is the middle 70 % of its picture's width: measured on the shipped pictures)
      const pw = v.pic[2] - v.pic[0], mid = (v.pic[0] + v.pic[2]) / 2, whole = v.art[3] <= v.h && mid - pw * 0.35 >= v.art[0] - 1 && mid + pw * 0.35 <= v.art[2] + 1 && v.pic[3] - v.art[3] <= 24;
      if (!whole) bad.push(`${id}: the car is cut: ${JSON.stringify(v)}`); if (!v.act || v.act[1] > v.h || !v.hit) bad.push(`${id}: Drive is not in view: ${JSON.stringify(v)}`); said.push(`${id} window ${v.art[1]} to ${v.art[3]}, Drive ${v.act?.join(' to ')}`);
    }
    if (h < 500 && id === 'oc_vespera') {
      const over = await p.evaluate(() => { const c = document.querySelector('.car-track > .centred'), foot = c.querySelector('.gx-act').getBoundingClientRect().top; return [...c.querySelectorAll('.gx-wear button')].map((b) => { const r = b.getBoundingClientRect(), m = b.querySelector('em'), t = m.getBoundingClientRect(); return { all: Math.round(r.height), seen: Math.round(foot - r.top), name: t.bottom <= foot + 0.5 && m.scrollWidth <= m.clientWidth + 1 }; }); });
      if (over.length !== 2 || over.some((b) => b.all < 44 || b.seen < b.all || !b.name)) bad.push(`oc_vespera: the two bodies are not in view over Drive: ${JSON.stringify(over)}`); said.push(`its two bodies ${over.map((b) => `${Math.min(b.seen, b.all)} of ${b.all}`).join(' and ')} px in view`);
    }
    if (w === 393 || w === 430 || (w === 375 && id === 'oc_vespera')) { if (!v.act || v.act[1] > v.bar || !v.hit) bad.push(`${id}: Drive is under the tab bar: ${v.act} against ${v.bar}`); said.push(`${id} Drive to ${v.act?.[1]} of ${v.bar}`); }
    if (id === 'oc-hyper') await p.screenshot({ path: path.join(out, `cars-${w}.jpg`), type: 'jpeg', quality: 80 });
  }
  await car('oc-hyper'); await view('Paint & Wheels'); bad.push(...(await audit()).map((x) => `paint: ${x}`));
  await p.evaluate(() => document.querySelector('.gx-chip.locked')?.click()); await wait(300); bad.push(...(await audit()).map((x) => `a try: ${x}`));
  await p.screenshot({ path: path.join(out, `paint-${w}.jpg`), type: 'jpeg', quality: 80 });
  expect(bad.length === 0, `${bad.length}: ${bad.slice(0, 7).join('; ')}`); return said.join('; ');
});
// (2026-12-28) the row of cars on the narrow phones: each name whole beside its badge, each card as wide as the others and in the
// middle, the four numbers apart, no words out of their card. On two pages: nothing collected (the items to collect, the ways to get
// one) and everything collected (each Drive)
await check('320 to 430 px: every car\'s name clear of its badge, its card in the middle, its numbers apart', async () => {
  const bad = [], said = [], low = []; let least = 1e9, near = 1e9, seen = 0;
  for (const all of [false, true]) {
    const c2 = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await c2.addInitScript(([ledger, owned]) => { localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', owner: false, character: 'tyrone' })); localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ ...ledger, owned, clock: Date.now() - 1000 })); }, [LEDGER, all ? [...LEDGER.owned, 'oc_halo'] : []]);
    const q = await c2.newPage(); q.setDefaultTimeout(60000); q.on('pageerror', (e) => errors.push(e.message)); await q.goto(url); await q.waitForFunction(() => window.__game?.net && document.querySelector('.nx-t [data-tab]') && !document.querySelector('.loadbar, .loading-screen'), null, { timeout: 300000, polling: 200 });
    if (all) await q.evaluate(() => { const g = window.__game.profile; g.p.vehicles = [...new Set([...g.p.vehicles, 'rossini-brio', 'vela-e', 'rossini-corsa'])]; g.save(); });
    await q.locator('.nx-t [data-tab="garage"]').click(); await q.waitForSelector('.car-track > .centred');
    const ids = await q.evaluate(() => [...document.querySelectorAll('[data-tab-car]')].map((b) => b.dataset.tabCar)); expect(ids.length >= 7, `the row has ${ids}`);
    for (const [w, h] of [[320, 568], [344, 882], [360, 740], [375, 667], [390, 844], [430, 932]]) { await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(400);
      for (const id of ids) {
        await q.evaluate((id) => document.querySelector(`[data-tab-car="${id}"]`).click(), id); await q.waitForFunction((id) => document.querySelector('.car-track > .centred').dataset.car === id, id); await q.waitForTimeout(500);
        await q.evaluate(async () => { const t = document.querySelector('.car-track'); for (let same = 0, was = -1; same < 12;) { await new Promise(requestAnimationFrame); same = t.scrollLeft === was ? same + 1 : 0; was = t.scrollLeft; } });   // (the glide has ended)
        const r = await q.evaluate(() => {
          const c = document.querySelector('.car-track > .centred'), b = c.getBoundingClientRect(), t = document.querySelector('.car-track').getBoundingClientRect(), words = (e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].filter((x) => x.width > 1); };
          // the plate's left edge leans: 16 px further right at its top than at its foot
          const tab = c.querySelector('.gx-tab').getBoundingClientRect(), name = c.querySelector('.carhead b'), clear = Math.min(...[name, c.querySelector('.carhead .chip')].flatMap(words).map((x) => (x.top + x.height * 0.2 >= tab.bottom - 2 ? 99 : tab.left - x.right)));
          const nums = [...c.querySelectorAll('.car-stats dd')].map((x) => words(x)[0]), labels = [...c.querySelectorAll('.car-stats dt')].map((x) => words(x)[0]), gap = (l) => Math.min(...l.slice(1).map((x, i) => x.left - l[i].right));
          const out = [], small = [], walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
          for (let n = walk.nextNode(); n; n = walk.nextNode()) { const e = n.parentElement; if (!n.data.trim() || e.closest('svg, .gx-said, .car-slot, [aria-hidden="true"]')) continue; const box = (e.closest('.gx-part > span, button') ?? c.querySelector('.gx-in')).getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(n); if (e.closest('.gx-tab')) continue;
            if ([...g.getClientRects()].some((x) => x.width > 1 && (x.right > box.right + 0.5 || x.left < box.left - 0.5))) out.push(n.data.trim().slice(0, 24)); if (parseFloat(getComputedStyle(e).fontSize) < 11) small.push(n.data.trim().slice(0, 24)); }
          const drive = c.querySelector('.drive-car')?.getBoundingClientRect();
          return { wide: +b.width.toFixed(1), off: +((b.left + b.right - t.left - t.right) / 2).toFixed(1), clear: +clear.toFixed(1), cut: name.scrollWidth > name.clientWidth + 1 && getComputedStyle(name).overflow !== 'visible', gap: +gap(nums).toFixed(1), labels: +gap(labels).toFixed(1), out, small, drive: drive && Math.round(document.querySelector('.nx-t').getBoundingClientRect().top - drive.bottom) };
        });
        seen++; least = Math.min(least, r.clear); near = Math.min(near, r.gap);
        const say = [r.clear < 0 && `its name is ${-r.clear} px under the badge`, r.cut && 'its name is cut', Math.abs(r.wide - (w - 48)) > 1 && `its card is ${r.wide} px wide, not ${w - 48}`, Math.abs(r.off) > 1.5 && `its card is ${r.off} px off the middle`, r.gap < 8 && `its numbers are ${r.gap} px apart`, r.labels < 3 && `the words under them are ${r.labels} px apart`, r.out.length && `out of its box: ${r.out}`, r.small.length && `under 11 px: ${r.small}`].filter(Boolean);
        if (say.length) bad.push(`${id} at ${w}${all ? ' (collected)' : ''}: ${say.join(', ')}`); if (r.drive < 0) low.push(`${id} at ${w} x ${h} by ${-r.drive}`);
        if (w === 320 || process.env.PICS) await q.screenshot({ path: path.join(out, `row-${w}-${all ? 'have' : 'not'}-${id}.jpg`), type: 'jpeg', quality: 80 });
      } }
    await c2.close();
  }
  if (low.some((x) => x.startsWith('oc_halo'))) bad.push(`the OC Halo's Drive is under the tab bar: ${low.join('; ')}`);
  said.push(`${seen} cards, names at least ${least} px clear, numbers at least ${near} px apart`, `Drive reached by a scroll: ${low.join('; ') || 'none'}`);
  expect(!bad.length, `${bad.length}: ${bad.slice(0, 12).join('; ')}`); return said.join('; ');
});
// (2026-12-27) text at 200 %, as a phone or its browser may show it: one column that scrolls, and no words over other words, a button's
// over its edge, or anything past the card's sides
const TWICE = (z) => p.evaluate((z) => { document.documentElement.style.setProperty('-webkit-text-size-adjust', z); document.documentElement.style.setProperty('text-size-adjust', z); }, z);
const crossed = () => p.evaluate(() => {
  const W = innerWidth, list = [], bad = [], gx = document.querySelector('#gx'), shown = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); if (c.visibility === 'hidden' || +c.opacity < 0.05 || c.clipPath.startsWith('inset(50%')) return false; } return true; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { const e = n.parentElement; if (!n.data.trim() || !e.closest('#gx, #gx-head, .nx-t') || e.closest('svg, style') || (e.closest('.car-track') && !e.closest('.centred')) || !shown(e)) continue;
    const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) if (b.width > 1) list.push({ t: n.data.trim().slice(0, 24), l: b.left, r: b.right, y0: b.top + b.height * 0.18, y1: b.bottom - b.height * 0.18, bar: !!e.closest('.nx-t'), head: !!e.closest('#gx-head'), e }); }
  for (let i = 0; i < list.length; i++) { const a = list[i]; if (a.l < -1 || a.r > W + 1) bad.push(`"${a.t}" runs off the screen (${Math.round(a.l)} to ${Math.round(a.r)} of ${W})`);
    const box = a.e.closest('.nx-t, button, .gx-in')?.getBoundingClientRect(); if (box && (a.l < box.left - 1.5 || a.r > box.right + 1.5 || a.y0 < box.top - 1 || a.y1 > box.bottom + 1)) bad.push(`"${a.t}" runs over its box`);
    for (let j = i + 1; j < list.length; j++) { const b = list[j]; if (a.bar !== b.bar || a.head !== b.head) continue; if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1) bad.push(`"${a.t}" over "${b.t}"`); } }
  return { bad: [...new Set(bad)], words: list.length, size: parseFloat(getComputedStyle(gx.querySelector('.gx-probe')).fontSize) };
});
for (const [w, h] of [[667, 375], [844, 390], [932, 430], [375, 667]]) await check(`${w} x ${h}, text at 200 %: no words over others or past their box`, async () => {
  await p.setViewportSize({ width: w, height: h }); await TWICE('200%'); await wait(500); const bad = []; let words = 0;
  try {
    await view('Cars');
    for (const id of ['oc_vespera', 'oc-hyper', 'rossini-gt', 'rossini-scarlatta']) { await car(id, 300); await page(0); const r = await crossed(); expect(r.size === 40, `the text is not at 200 %: ${r.size}`); words += r.words; bad.push(...r.bad.map((x) => `${id}: ${x}`)); if (id === 'oc_vespera') await p.screenshot({ path: path.join(out, `text200-${w}.jpg`), type: 'jpeg', quality: 80 }); }
    await view('Paint & Wheels'); await page(0); const r = await crossed(); words += r.words; bad.push(...r.bad.map((x) => `paint: ${x}`)); await p.screenshot({ path: path.join(out, `text200-paint-${w}.jpg`), type: 'jpeg', quality: 80 });
  } finally { await TWICE('100%'); await wait(300); await view('Cars'); }
  expect(bad.length === 0, `${bad.length}: ${bad.slice(0, 12).join('; ')}`); return `${words} pieces of text`;
});
// (2026-12-27) not collected yet, on its side: the two items to collect stand whole over the button on arrival, a finger's size, with
// their names. Last, on a page of its own: the wallet is read once
await check('sideways, not collected: the OC Vespera\'s two items are in view over the button', async () => {
  const c2 = await browser.newContext({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }), said = [];
  await c2.addInitScript((ledger) => { localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', owner: false, character: 'tyrone' })); localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ ...ledger, owned: ['aurora_wrap'], clock: Date.now() - 1000 })); }, LEDGER);
  const q = await c2.newPage(); q.setDefaultTimeout(60000); q.on('pageerror', (e) => errors.push(e.message)); await q.goto(url); await q.waitForFunction(() => window.__game?.net && document.querySelector('.nx-t [data-tab]') && !document.querySelector('.loadbar, .loading-screen'), null, { timeout: 300000, polling: 200 });
  await q.locator('.nx-t [data-tab="garage"]').click(); await q.waitForSelector('.car-track > .centred');
  for (const [w, h] of [[667, 375], [844, 390], [932, 430], [375, 667]]) {
    await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(500); await q.evaluate(() => document.querySelector('[data-tab-car="oc_vespera"]').click()); await q.waitForFunction(() => document.querySelector('.car-track > .centred').dataset.car === 'oc_vespera'); await q.waitForTimeout(700); await q.evaluate(() => document.querySelector('.sheet-scroll').scrollTo({ top: 0, behavior: 'instant' }));
    const r = await q.evaluate(() => { const c = document.querySelector('.car-track > .centred'), act = c.querySelector('.gx-act').getBoundingClientRect(), bar = document.querySelector('.nx-t').getBoundingClientRect(); return { act: act.top, low: act.bottom, foot: bar.width > bar.height ? bar.top : innerHeight, parts: [...c.querySelectorAll('.gx-sub + .gx-parts .gx-part')].map((b) => { const r = b.getBoundingClientRect(), n = b.querySelector('b'), t = n.getBoundingClientRect(); return { h: Math.round(r.height), low: Math.round(r.bottom), name: n.textContent, whole: t.right <= r.right && t.bottom <= r.bottom && n.scrollWidth <= n.clientWidth + 1 }; }) }; });
    await q.screenshot({ path: path.join(out, `collect-${w}.jpg`), type: 'jpeg', quality: 80 });
    expect(r.parts.length === 2 && r.low <= r.foot && r.parts.every((b) => b.h >= 44 && b.low <= r.act + 0.5 && b.whole), `${w} x ${h}: ${JSON.stringify(r)}`); said.push(`${w}: ${r.parts.map((b) => b.h).join(' and ')} px over ${Math.round(r.act)}`);
  }
  await c2.close(); return said.join('; ');
});
expect(errors.length === 0, errors.join(' | '));
console.log(`${n - bad} of ${n} checks passed`);
await browser.close();
process.exit(bad ? 1 : 0);
