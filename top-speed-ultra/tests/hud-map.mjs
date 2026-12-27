// The map and the street prompts in a drive (owner, 2026-12-24: "make the back to freeway button etc disappear after a
// few seconds or make it look more organized. And also make sure to display the map at the top right unless going past
// 100mph"). A phone's own settings (the Minimal HUD), the Hypercar with its JUMP, real touches; about two minutes:
//   node tests/hud-map.mjs           GAME_HTML: another build; HUD_SHOTS: a folder for pictures
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setInsets } from './safe-areas.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME = pathToFileURL(process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html')).href;
const OUT = path.join(ROOT, 'tests', 'out'), WARM = pathToFileURL(path.join(OUT, 'warm.html')).href, SHOTS = process.env.HUD_SHOTS;
mkdirSync(OUT, { recursive: true }); writeFileSync(path.join(OUT, 'warm.html'), '<!doctype html><meta charset="utf-8"><title>warm</title>');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));

// the phones: a small iPhone, a 6.1" in Safari, the same and a 6.9" as an app, and one on its side
const PHONES = [[375, 667, { top: 20 }], [393, 739, { bottom: 34 }], [393, 852, { top: 59, bottom: 34 }], [430, 932, { top: 59, bottom: 34 }], [852, 393, { left: 59, right: 59, bottom: 21 }]];
const MPH = 1 / 2.23694, THIN = 48;   // a folded key: 44 px, at most this wide
let fails = 0;
const ok = (c, msg) => { console.log(`  ${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ctx = await browser.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
await ctx.addInitScript(() => {
  if (location.pathname.endsWith('/warm.html') || localStorage.getItem('hm.seeded')) return;
  localStorage.setItem('hm.seeded', '1');
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', look: 'ultra', qualityChosen: true, adaptive: false, owner: true, start: 'Anaheim: Orangewood Studio', density: 'light', time: 'day', weather: 'clear', handling: 0.35 }));
  for (const k of ['retrotbar', 'radial', 'hbslide', 'turn']) localStorage.setItem('tsu.hint.' + k, '1');
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
});
const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(90000);
p.on('pageerror', (e) => errors.push(String(e)));
await p.goto(WARM); await p.goto(GAME);
await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar'), null, { polling: 200 });
await p.evaluate(() => { const g = window.__game; g.chooseOwnerCar('oc-hyper'); g.applyCarChoice(); });
async function start(mode) {
  await p.getByRole('radio', { name: mode }).click();
  await p.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await p.waitForFunction(() => !window.__game.inAttract && document.querySelector('.touch') && !document.querySelector('.overlay.menu, .loadbar'), null, { polling: 200 });
}
const size = async ([width, height, insets]) => { await p.setViewportSize({ width, height }); await setInsets(p, { top: 0, right: 0, bottom: 0, left: 0, ...insets }); await sleep(250); };

await p.evaluate(() => {
  const g = window.__game, V3 = g.camera.position.constructor;
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  // on screen to the eye: drawn, opaque, inside the window
  const shown = (e) => {
    if (!e) return false;
    const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) return false;
    let op = 1; for (let a = e; a?.nodeType === 1; a = a.parentElement) { const c = getComputedStyle(a); if (c.display === 'none' || c.visibility === 'hidden') return false; op *= Number(c.opacity); }
    return op > 0.95;
  };
  // the parts a prompt or the map must keep clear of (the map's ring stands for the map)
  const PARTS = ['.hud-plate', '.tbar .tbtn', '.hud-compass', '.hud-road', '.hud-bests', '.hud-drift', '.hud-ability', '.hud-thrustbtn', '.touch-steer', '.pedal', '.notice', '.venue-prompt', '.activity-guide'];
  window.hm = {
    hold(on) { g.sendHud(); g.testHold = on; g.paused = on; },
    map: () => shown(document.querySelector('.corner.map')) && shown(document.querySelector('.hud-compass')),
    prompt() { const e = document.querySelector('.venue-prompt'); return e && shown(e) ? { ...box(e), w: Math.round(e.offsetWidth), h: Math.round(e.offsetHeight), says: e.getAttribute('aria-label'), text: e.innerText.replace(/\s+/g, ' ') } : null; },
    // the emblem in the middle of the wheel, as the seat sees it
    emblem() {
      const o = g.car.steeringWheel; if (!o || g.cam !== 'cockpit') return null;
      const c = o.getWorldPosition(new V3()).project(g.camera), k = innerWidth / 2, x = k + c.x * k, y = (1 - c.y) * innerHeight / 2;
      return { l: x - 24, t: y - 24, r: x + 24, b: y + 24 };
    },
    clashes() {
      const all = []; for (const s of PARTS) for (const e of document.querySelectorAll(s)) if (shown(e)) all.push([e.getAttribute('aria-label')?.slice(0, 24) || s, box(e), e]);
      const em = hm.emblem(), out = []; if (em) all.push(["the wheel's emblem", em]);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const [n, a, x] = all[i], [m, b, y] = all[j]; if (x && y ? x.contains(y) || y.contains(x) : n === '.notice') continue;   // (a notice has its own place over the wheel, notices.css, and goes by itself)
        const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (w > 1 && h > 1) out.push(`${n} on ${m} (${Math.round(w)} x ${Math.round(h)} px)`);
      }
      return out;
    },
    // the right column, top to bottom: each part's sides, and the gap to the one above (the map's own sides, its ring's foot)
    column() {
      const c = ['.corner.map', '.hud-roadname', '.hud-bests'].map((s) => document.querySelector(s)).filter(shown).map(box);
      if (hm.map()) c[0].b = box(document.querySelector('.hud-compass')).b;
      return { n: c.length, left: c.map((b) => Math.round(b.l)), right: c.map((b) => Math.round(innerWidth - b.r)), gaps: c.slice(1).map((b, i) => Math.round(b.t - c[i].b)) };
    },
    freeway(label, s, mph) {
      hm.hold(false); g.navigateTo(null); if (g.inAnaheim) g.leaveCity();
      const road = g.findMain(label); g.lastMain = road; g.placeCar(road, s, 2, mph / 2.23694); g.traffic.cars.length = 0; g.stream(300); g.fastForward(1, {}, mph / 2.23694); g.navNow();
    },
    exitAhead() {
      hm.hold(false); g.navigateTo(null); if (g.inAnaheim) g.leaveCity();
      const j = g.net.paths[209].inc.find((k) => k.to.main); g.placeCar(j.to, Math.max(5, j.toS - 1500), 1, 26); g.traffic.cars.length = 0; g.stream(300); g.fastForward(1, {}, 26); hm.hold(true);
    },
  };
});
const ev = (f, a) => p.evaluate(f, a), look = () => ev(() => ({ map: hm.map(), prompt: hm.prompt(), idle: !!document.querySelector('.app.hud-idle'), mph: Math.round(Math.abs(window.__game.phys.vx) * 2.23694) }));
const shot = async (name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.jpg`, type: 'jpeg', quality: 85 }); };
const cdp = await ctx.newCDPSession(p);
const finger = async (sel) => { const b = await p.locator(sel).boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }] }); };
const lift = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
// every phone: nothing on anything, and the column's edges in line and its gaps the same. `open` keeps the prompt in full
// for the measuring (five phones can take longer than its five seconds)
async function tidy(state, { column = true, open = false } = {}) {
  const bad = [];
  for (const s of PHONES) {
    await size(s);
    if (open) { await ev(() => document.querySelector('.venue-prompt')?.removeAttribute('data-folded')); await sleep(450); }
    const r = await ev(() => ({ clash: hm.clashes(), col: hm.column() })), up = s[0] < s[1], at = `${s[0]}x${s[1]}`;
    if (r.clash.length) bad.push(`${at}: ${r.clash.join(', ')}`);
    if (up && column && (r.col.n < 2 || new Set(r.col.left).size > 1 || new Set(r.col.right).size > 1 || new Set(r.col.gaps).size > 1)) bad.push(`${at}: the column's left ${r.col.left}, right ${r.col.right}, gaps ${r.col.gaps}`);
    await shot(`${state.replace(/\W+/g, '-')}-${at}`);
  }
  await size(PHONES[1]);
  if (open) await ev(() => document.querySelector('.venue-prompt')?.setAttribute('data-folded', ''));
  ok(!bad.length, `${state}: nothing touches on ${PHONES.length} phones${bad.length ? ': ' + bad.join('; ') : ''}`);
}

console.log('on the streets, about 21 mph, only GAS held');
await start(/Free Drive/);
await ev(() => { const g = window.__game; g.setCam('cockpit'); g.camBlend = 1; g.traffic.cars.length = 0; g.fastForward(9, {}, 9.4); hm.hold(true); });
await p.waitForFunction(() => hm.prompt()?.says.startsWith('Back to the freeway')).catch(() => {});
let a = await look();
ok(a.prompt?.w > 120 && a.prompt.h >= 44, `the way back opens in full: "${a.prompt?.text}", ${a.prompt?.w} x ${a.prompt?.h} px`);
await ev(() => { const g = window.__game; hm.hold(false); window.__cap = setInterval(() => { if (g.phys.vx > 9) g.phys.vx = 9; }, 16); });   // (GAS would run away with it)
await finger('.pedal.gas'); await sleep(10000);
a = await look(); await ev(() => { clearInterval(window.__cap); hm.hold(true); }); await lift();
ok(a.idle && a.mph >= 15 && a.mph <= 32 && a.map, `after 10 s at ${a.mph} mph the map is ${a.map ? 'up' : 'gone'} at the top right (Minimal HUD, idle: ${a.idle})`);
ok(a.prompt && a.prompt.w >= 44 && a.prompt.w <= THIN && a.prompt.h >= 44 && /^Back to the freeway: /.test(a.prompt.says), `the prompt is a small key: ${a.prompt?.w} x ${a.prompt?.h} px, named "${a.prompt?.says}"`);
await tidy('streets, the prompt open', { open: true });
await tidy('streets, the prompt folded');
// another freeway to go back to is news; at an outing's start the key makes room for its card
await ev(() => { const g = window.__game; hm.hold(false); g.cityMain = 'I-5 South'; g.fastForward(0.2, {}, 9); hm.hold(true); });
await p.waitForFunction(() => hm.prompt()?.w > 120).catch(() => {}); a = await look();
ok(a.prompt?.w > 120 && /I-5 South/.test(a.prompt.says), `another freeway's name opens it again: "${a.prompt?.text}"`);
await ev(() => { const g = window.__game, q = g.city.graph.locate(-5727.8, -8812.43, 1.5686); hm.hold(false); g.placeCar(q.path, q.s, q.path.laneOf(q.d), 0); g.cityMain = 'CA-57 North'; g.fastForward(0.3); hm.hold(true); });
await p.waitForSelector('[data-nearby-activity]'); await sleep(600); a = await look();
ok(a.prompt?.w <= THIN && /CA-57/.test(a.prompt.says), `news beside an outing's card, it is the key all the same (${a.prompt?.w} px, "${a.prompt?.says}")`);
await tidy("at an outing's start");
await p.locator('.street-prompt').tap();
a = await ev(() => ({ route: !!window.__game.streetRoute, name: window.__game.routeName }));
ok(a.route, `one tap on it starts the guidance (to ${a.name})`);
await ev(() => { const g = window.__game; hm.hold(false); g.fastForward(1, {}, 9); hm.hold(true); }); await sleep(300);
a = await look(); ok(!a.prompt && a.map, `with the route running it is gone (${a.prompt?.says ?? 'none'}), the map ${a.map ? 'up' : 'gone'}`);
await tidy('streets, with a route');
const long = await ev(() => {   // the longest names of the streets the drive reaches, as the chip shows them
  const g = window.__game, out = {}, el = document.querySelector('.hud-roadname > span:last-child'), hud = g.ev.hud;
  for (const road of ['East Orangewood Avenue', 'West Orangewood Avenue', 'South State College Boulevard', 'South Mountain View Avenue', 'South Dupont Drive']) {
    g.ev.hud = (h) => hud({ ...h, road }); g.sendHud(); const c = document.querySelector('.hud-roadname').getBoundingClientRect(), r = document.querySelector('.hud-bests').getBoundingClientRect();
    out[el.dataset.street] = Math.abs(c.left - r.left) < 1 && Math.abs(c.right - r.right) < 1 && el.scrollWidth <= el.clientWidth;
  }
  g.ev.hud = hud; g.sendHud(); return out;
});
ok(Object.values(long).every(Boolean) && Object.keys(long).length === 5, `a long street's name stays whole and inside the column: ${Object.keys(long).join(', ')}`);

console.log('the map by speed, on the freeway');
const at = async (mph) => { await ev((v) => { hm.hold(false); window.__game.fastForward(0.6, {}, v); window.__game.phys.vx = v; hm.hold(true); }, mph * MPH); await sleep(700); return look(); };
await ev(() => { hm.freeway('I-405 North', 9000, 65); hm.hold(true); }); await sleep(6200);
const run = []; for (const mph of [65, 95, 120, 95, 92, 80]) run.push([mph, await at(mph)]);
ok(run.map(([, r]) => (r.map ? 'up' : 'gone')).join() === 'up,up,gone,gone,gone,up', `the map at ${run.map(([m, r]) => `${m} mph ${r.map ? 'up' : 'gone'}`).join(', ')}`);
// back and forth between 91 and 99: what it was, it stays
let turns = 0; for (const from of [120, 80]) { let was = (await at(from)).map; for (const mph of [97, 92, 99, 91]) { const now = (await at(mph)).map; if (now !== was) turns++; was = now; } }
ok(turns === 0, `91 to 99 mph and back, from above and from below: it changed ${turns} times`);
await at(65); await tidy('freeway');
await ev(() => { hm.hold(false); window.__game.navigateTo('I-5 South'); window.__game.fastForward(0.6, {}, 53.6); window.__game.phys.vx = 53.6; hm.hold(true); }); await sleep(900);
a = await ev(() => ({ map: hm.map(), turn: document.querySelector('.hud-nav')?.innerText.replace(/\s+/g, ' ').trim(), auto: !!document.querySelector('.tbtn.auto') }));
ok(!a.map && /\d/.test(a.turn ?? ''), `120 mph with a route: the map steps aside, the next turn stays ("${a.turn}")`);
await tidy('120 mph with a route', { column: false });

console.log('the exit ahead');
await ev(() => hm.exitAhead()); await sleep(900);
a = await look(); ok(a.prompt?.w > 120 && /^Exit/.test(a.prompt.says), `an exit to the streets ahead opens it: "${a.prompt?.text}"`);
await sleep(5200); a = await look(); ok(a.prompt?.w <= THIN && a.map, `5 s later it is a key again (${a.prompt?.w} px)`);
await tidy('exit ahead, the prompt open', { open: true });
await tidy('exit ahead, the prompt folded');
await ev(() => { const g = window.__game; hm.hold(false); g.fastForward(6, {}, 26); hm.hold(true); }); await sleep(400);
a = await look(); ok(a.prompt?.w <= THIN, `nearer the same exit it stays folded ("${a.prompt?.says}", ${a.prompt?.w} px)`);
// (both taps in the page, one HUD update apart: a slow frame here is longer than a double tap)
a = await ev(async () => {
  const g = window.__game, t = performance.now(), next = () => new Promise((r) => setTimeout(r, 10));
  document.querySelector('.street-prompt').click(); g.sendHud();
  while (!document.querySelector('.tbtn.auto') && performance.now() - t < 3000) await next();
  const key = document.querySelector('.tbtn.auto'), ms = Math.round(performance.now() - t); key?.click();
  const twice = g.autoDriving; await new Promise((r) => setTimeout(r, 700)); if (!twice) key?.click();
  const later = g.autoDriving; g.setAutoDrive(false);
  return { route: !!g.routeTarget, gone: !document.querySelector('.street-prompt'), ms, twice, later };
});
ok(a.route && a.gone && !a.twice && a.later, `a tap starts the route and Auto-drive's key takes its place; a double tap (${a.ms} ms) does not switch that on (${a.twice}), a tap later does (${a.later})`);

console.log('the window itself');
await ev(() => { hm.freeway('I-405 North', 9000, 65); hm.hold(true); });
const corner = () => ev(() => window.__game.settings.corner), seen = [];
for (let i = 0; i < 3; i++) { await p.locator('.corner').tap(); await sleep(200); seen.push(await corner()); if (seen.at(-1) === 'off') break; }
ok(seen.join() === 'sky,map,sky', `taps on it: ${seen.join(', ')} (never off)`);
await ev(() => { const g = window.__game; for (let i = 0; i < 3 && g.settings.corner !== 'off'; i++) g.cycleCorner(); }); await sleep(5200);
a = await ev(() => ({ off: window.__game.settings.corner, key: (() => { const b = document.querySelector('.mapbtn')?.getBoundingClientRect(); return !!b && b.right > innerWidth - 40 && getComputedStyle(document.querySelector('.mapbtn')).visibility === 'visible'; })() }));
ok(a.off === 'off' && a.key, `turned off it stays off, with a Map key in its corner (${a.key})`);
if (a.key) { await p.locator('.mapbtn').tap(); await sleep(300); }
ok((await corner()) === 'map' && (await look()).map, 'the key brings the map back');

console.log('Pursuit');
await ev(() => { hm.hold(false); window.__game.quitToMenu(); }); await p.waitForSelector('.overlay.menu');
await start(/Pursuit/); await sleep(1500);
a = await ev(() => ({ map: hm.map(), heat: document.querySelector('.app').dataset.heat }));
ok(!a.map && !!a.heat, `the heat box has the corner, as before (heat ${a.heat}, the map ${a.map ? 'up' : 'hidden'})`);
ok(!errors.length, `no page errors${errors.length ? ': ' + errors.join('; ') : ''}`);

await browser.close();
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
