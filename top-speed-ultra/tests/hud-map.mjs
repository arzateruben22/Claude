// The map and the street prompts in a drive (owner, 2026-12-24: "make the back to freeway button etc disappear after a
// few seconds or make it look more organized. And also make sure to display the map at the top right unless going past
// 100mph"). A phone's own settings (the Minimal HUD), the Hypercar with its JUMP, real touches; about three minutes:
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
  // how much of it is drawn (0: not there); on screen to the eye: opaque and inside the window
  const drawn = (e) => {
    if (!e) return 0;
    const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return 0;
    let op = 1; for (let a = e; a?.nodeType === 1; a = a.parentElement) { const c = getComputedStyle(a); if (c.display === 'none' || c.visibility === 'hidden') return 0; op *= Number(c.opacity); }
    return op;
  };
  const shown = (e) => { if (drawn(e) <= 0.95) return false; const b = box(e); return b.l >= -1 && b.t >= -1 && b.r <= innerWidth + 1 && b.b <= innerHeight + 1; };
  // the parts a prompt or the map must keep clear of (the map's ring stands for the map)
  const PARTS = ['.hud-plate', '.tbar .tbtn', '.hud-compass', '.hud-road', '.hud-bests', '.hud-drift', '.hud-ability', '.hud-thrustbtn', '.touch-steer', '.pedal', '.notice', '.venue-prompt', '.activity-guide',
    '.corner.sky', '.hud-heat', '.hud-swat', '.heat-radio', '.hud-rear', '.activity-result', '.tag-hud', '.tag-line-ws', '.tag-moment', '.tag-splash', '.tag-result'];   // (.hud-rear: the rear view's frame, the game draws the picture inside it)
  window.hm = {
    // the rear view's place for the window as it is now (it is measured twice a second on the drive)
    rear() { g.rearAt = -1e9; if (g.rearShown()) g.rearPlace(innerWidth, innerHeight, innerHeight > innerWidth); return g.rearShown(); },
    hold(on) { g.sendHud(); g.testHold = on; g.paused = on; },
    map: () => shown(document.querySelector('.corner.map')) && shown(document.querySelector('.hud-compass')),
    prompt() { const e = document.querySelector('.venue-prompt'); return e && shown(e) ? { ...box(e), w: Math.round(e.offsetWidth), h: Math.round(e.offsetHeight), says: e.getAttribute('aria-label'), text: e.innerText.replace(/\s+/g, ' ') } : null; },
    // the emblem in the middle of the wheel, as the seat sees it
    emblem() {
      const o = g.car.steeringWheel; if (!o || g.cam !== 'cockpit') return null;
      const c = o.getWorldPosition(new V3()).project(g.camera), k = innerWidth / 2, x = k + c.x * k, y = (1 - c.y) * innerHeight / 2;
      return { l: x - 24, t: y - 24, r: x + 24, b: y + 24 };
    },
    // which parts lie on one another, and which are cut by the window's edge or in the notch's strip
    clashes(safe = {}) {
      const all = [], out = []; for (const s of PARTS) for (const e of document.querySelectorAll(s)) if (drawn(e) > 0.05) all.push([e.getAttribute('aria-label')?.slice(0, 24) || s, box(e), e]);
      // (the SWAT tab grows out of the screen's left edge by design, its words stand clear of the notch: only its left side is let off)
      for (const [n, b] of all) if (b.t < (safe.top ?? 0) - 1 || b.l < (n === '.hud-swat' ? 0 : safe.left ?? 0) - 1 || b.r > innerWidth - (safe.right ?? 0) + 1 || b.b > innerHeight - (safe.bottom ?? 0) + 1) out.push(`${n} is past the safe area (${[b.l, b.t, b.r, b.b].map(Math.round)})`);
      const em = hm.emblem(); if (em && !document.querySelector('.activity-result, .tag-result')) all.push(["the wheel's emblem", em]);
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
    // everything on its way is there (a turned phone's boxes slide to their places)
    settle() { void document.body.offsetHeight; for (const a of document.querySelector('.app').getAnimations({ subtree: true })) if (a instanceof CSSTransition) a.finish(); },
    root: () => { const R = document.querySelector('.hud'); return { wake: R.hasAttribute('data-wake'), fast: R.hasAttribute('data-fast'), fresh: R.hasAttribute('data-road-new'), idle: !!document.querySelector('.app.hud-idle'), mph: Math.round(g.phys.vx * 2.23694), sign: drawn(document.querySelector('.hud-road')) > 0.05 }; },
    // the change of speed, step by step on the transitions' own clock (this machine's frames are too slow to film it): how
    // much of the map is left while the score box or the road's name lies on it
    crossing(v) {
      const of = (s) => document.querySelector(s), parts = ['.corner.map', '.hud-compass', '.hud-road', '.hud-bests'].map(of), out = [];
      for (const e of parts) for (const a of e.getAnimations()) a.finish();
      g.phys.vx = v; g.sendHud(); void document.body.offsetHeight;
      const all = parts.flatMap((e) => e.getAnimations()); all.forEach((a) => a.pause());
      let last = 0; for (const a of all) last = Math.max(last, a.effect.getComputedTiming().endTime);
      for (let t = 0; t <= last; t += 20) {
        for (const a of all) a.currentTime = t;
        const map = drawn(parts[0]), m = box(parts[1]);
        for (const e of [parts[2], parts[3]]) { const b = box(e), on = Math.min(map, drawn(e)); if (on > 0.02 && Math.min(b.r, m.r) - Math.max(b.l, m.l) > 1 && Math.min(b.b, m.b) - Math.max(b.t, m.t) > 1) out.push([t, +on.toFixed(2), e.className]); }
      }
      all.forEach((a) => a.finish());
      return { ms: last, moving: all.length, worst: out.sort((a, b) => b[1] - a[1])[0] ?? null };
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
const finger = async (sel, at = 0.5) => { const b = await p.locator(sel).boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width * at, y: b.y + b.height / 2, id: 1 }] }); };
const lift = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
// every phone: nothing on anything, and the column's edges in line and its gaps the same. `open` keeps the prompt in full
// for the measuring (five phones can take longer than its five seconds)
async function tidy(state, { column = true, open = false } = {}) {
  const bad = [];
  for (const s of PHONES) {
    await size(s);
    if (open) { await ev(() => document.querySelector('.venue-prompt')?.removeAttribute('data-folded')); await sleep(450); }
    const r = await ev((safe) => { hm.rear(); window.__game.sendHud(); hm.settle(); return { clash: hm.clashes(safe), col: hm.column() }; }, s[2]), up = s[0] < s[1], at = `${s[0]}x${s[1]}`;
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
// another freeway to go back to is news; a finger that rests on it past the five seconds is a tap all the same
await ev(() => { const g = window.__game; hm.hold(false); g.cityMain = 'I-5 South'; g.fastForward(0.2, {}, 9); hm.hold(true); });
await p.waitForFunction(() => hm.prompt()?.w > 120).catch(() => {}); a = await look();
ok(a.prompt?.w > 120 && /I-5 South/.test(a.prompt.says), `another freeway's name opens it again: "${a.prompt?.text}"`);
await finger('.venue-prompt', 0.2); await sleep(5600); a = await look(); await lift(); await sleep(300);
let b = await ev(() => { const g = window.__game, on = !!g.streetRoute; g.navigateTo(null); g.streetRoute = null; return on; });
ok(a.prompt?.w > 120 && b, `a finger on its words for 5.6 s: it waits (${a.prompt?.w} px), and the lift starts the route (${b})`);
// a finger already on its way when it folds: where it stood open takes that tap, and a second later that place is the road's again
const asItFolds = async (name, press) => {
  await ev((n) => { const g = window.__game; hm.hold(false); g.cityMain = n; g.fastForward(0.2, {}, 9); hm.hold(true); }, name);
  await p.waitForFunction(() => hm.prompt()?.w > 120).catch(() => {});
  return ev((press) => new Promise((done) => {
    const e = document.querySelector('.venue-prompt'), g = window.__game, r = e.getBoundingClientRect(), under = () => document.elementFromPoint(r.left + r.width * 0.4, r.top + r.height / 2), out = {};
    new MutationObserver((_, o) => {
      o.disconnect();
      setTimeout(() => { const u = under(); out.at = u.className; out.w = Math.round(e.getBoundingClientRect().width); if (press) u.click(); }, 450);
      setTimeout(() => { out.after = under().className; out.route = !!g.streetRoute; g.navigateTo(null); g.streetRoute = null; done(out); }, 1500);
    }).observe(e, { attributes: true, attributeFilter: ['data-folded'] });
  }), press);
};
a = await asItFolds('I-5 North', false); b = await asItFolds('CA-91 East', true);
ok(a.at === 'vp-late' && a.w <= THIN && !/vp-late|venue-prompt/.test(a.after) && !a.route, `as it folds, its old place still takes a tap (${a.at}, the key ${a.w} px), and 1.5 s later it is free again (${a.after || 'the road'})`);
ok(b.at === 'vp-late' && b.route, `a tap that lands there starts the route (${b.route})`);
// at an outing's start the key makes room for its card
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
const names = await ev(() => {   // every street the drive reaches, as the chip shows it, and one that is too long for any chip
  const g = window.__game, el = document.querySelector('.hud-roadname > span:last-child'), hud = g.ev.hud, c2 = document.createElement('canvas').getContext('2d'), cut = [], long = [];
  const wide = () => { const c = getComputedStyle(el, '::after'); c2.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; c2.letterSpacing = c.letterSpacing === 'normal' ? '0px' : c.letterSpacing; return c2.measureText(el.dataset.street).width - el.clientWidth; };
  const all = [...new Set(g.city.graph.links.map((l) => l.label).filter((l) => l && !/^(I|CA)-\d/.test(l)))], say = (road) => { g.ev.hud = (h) => hud({ ...h, road }); g.sendHud(); };
  for (const road of all) {
    say(road); const c = document.querySelector('.hud-roadname').getBoundingClientRect(), r = document.querySelector('.hud-bests').getBoundingClientRect();
    if (wide() > 0.5 || Math.abs(c.left - r.left) > 1 || Math.abs(c.right - r.right) > 1) cut.push(`${road}: "${el.dataset.street}" ${wide().toFixed(0)} px over`);
    if (road.length > 19) long.push(el.dataset.street);
  }
  say('Upper Santa Margarita Ranch Road'); const s = getComputedStyle(el, '::after'), dots = wide() > 0 && s.display === 'block' && s.overflow === 'hidden' && s.textOverflow === 'ellipsis' && parseFloat(s.fontSize) >= 11;
  g.ev.hud = hud; g.sendHud(); return { n: all.length, cut, long: [...new Set(long)], dots };
});
ok(names.n > 100 && !names.cut.length && names.dots, `all ${names.n} street names are whole in the chip${names.cut.length ? ': ' + names.cut.join('; ') : ''} (the long ones: ${names.long.join(', ')}); a longer one would end in dots (${names.dots})`);

console.log('the map by speed, on the freeway');
const at = async (mph) => { await ev((v) => { hm.hold(false); window.__game.fastForward(0.6, {}, v); window.__game.phys.vx = v; hm.hold(true); }, mph * MPH); await sleep(700); await ev(() => hm.settle()); return look(); };   // (the fade's own time is in 'past 100 mph and back')
await ev(() => { hm.freeway('I-405 North', 9000, 65); hm.hold(true); }); await sleep(6200);
const run = []; for (const mph of [65, 95, 120, 95, 92, 80]) run.push([mph, await at(mph)]);
ok(run.map(([, r]) => (r.map ? 'up' : 'gone')).join() === 'up,up,gone,gone,gone,up', `the map at ${run.map(([m, r]) => `${m} mph ${r.map ? 'up' : 'gone'}`).join(', ')}`);
// back and forth between 91 and 99: what it was, it stays
let turns = 0; for (const from of [120, 80]) { let was = (await at(from)).map; for (const mph of [97, 92, 99, 91]) { const now = (await at(mph)).map; if (now !== was) turns++; was = now; } }
ok(turns === 0, `91 to 99 mph and back, from above and from below: it changed ${turns} times`);
await at(65); await tidy('freeway');
// the map and the score box never lie on each other on the way (upright: the box takes the map's corner)
const cross = await ev((v) => [hm.crossing(120 * v), hm.crossing(80 * v)], MPH);
ok(cross.every((c) => c.moving >= 4 && c.ms <= 900 && (c.worst?.[1] ?? 0) < 0.2), `past 100 mph and back: at most ${Math.round(100 * Math.max(...cross.map((c) => c.worst?.[1] ?? 0)))} % of the map is left with the box or the road's name on it (${JSON.stringify(cross)})`);
// what wakes the HUD at speed must not bring the road's name back without its place: a hard brake, a tap
await ev(() => { hm.freeway('I-405 North', 9000, 65); hm.hold(true); }); await sleep(8500); await at(65);
await ev(() => { const g = window.__game; hm.hold(false); g.phys.vx = 80; g.sendHud(); for (let i = 0; i < 8 && g.phys.vx > 50; i++) { g.fastForward(0.1, { brake: 1 }); g.sendHud(); } hm.hold(true); }); await sleep(900);
a = await ev(() => { hm.settle(); return hm.root(); }); ok(a.fast && a.wake && !a.fresh && !a.sign, `a hard brake, still at ${a.mph} mph: the road's name stays away (${JSON.stringify(a)})`);
await tidy('braking hard at speed', { column: false });
await sleep(4300); await at(120); await p.touchscreen.tap(196, 330); await sleep(900);
a = await ev(() => { hm.settle(); return hm.root(); }); ok(a.fast && !a.idle && !a.fresh && !a.sign, `a tap at ${a.mph} mph: the same (${JSON.stringify(a)})`);
await tidy('120 mph after a tap', { column: false });
await at(65);
await ev(() => { hm.hold(false); window.__game.navigateTo('I-5 South'); window.__game.fastForward(0.6, {}, 53.6); window.__game.phys.vx = 53.6; hm.hold(true); }); await sleep(900);
a = await ev(() => ({ map: hm.map(), turn: document.querySelector('.hud-nav')?.innerText.replace(/\s+/g, ' ').trim(), auto: !!document.querySelector('.tbtn.auto') }));
ok(!a.map && /\d/.test(a.turn ?? ''), `120 mph with a route: the map steps aside, the next turn stays ("${a.turn}")`);
await tidy('120 mph with a route', { column: false });
await ev(() => { const g = window.__game, j = g.route[0]; hm.hold(false); g.placeCar(g.path, j.s - 600, 2, 53.6); g.traffic.cars.length = 0; g.navNow(); g.fastForward(0.3, {}, 53.6); g.phys.vx = 53.6; hm.hold(true); }); await sleep(8500);
a = await ev(() => { window.__game.sendHud(); return hm.root(); }); await sleep(900);
ok(a.fast && a.wake && !a.fresh, `${a.mph} mph, 600 m before the turn (${JSON.stringify(a)})`);
await tidy('120 mph close to the turn', { column: false });

console.log('the exit ahead');
await ev(() => hm.exitAhead()); await p.waitForFunction(() => hm.prompt()?.w > 120, null, { timeout: 6000 }).catch(() => {});   // (a slow picture)
a = await look(); ok(a.prompt?.w > 120 && /^Exit/.test(a.prompt.says), `an exit to the streets ahead opens it: "${a.prompt?.text}"`);
// (folding takes it a moment more, one slow frame here: measured when it is done, at most 1.5 s on)
await sleep(5200); await p.waitForFunction((w) => hm.prompt()?.w <= w, THIN, { polling: 50, timeout: 1500 }).catch(() => {}); a = await look(); ok(a.prompt?.w <= THIN && a.map, `5 s later it is a key again (${a.prompt?.w} px)`);
await tidy('exit ahead, the prompt open', { open: true });
await tidy('exit ahead, the prompt folded');
await ev(() => { const g = window.__game; hm.hold(false); g.fastForward(6, {}, 26); hm.hold(true); }); await sleep(400);
a = await look(); ok(a.prompt?.w <= THIN, `nearer the same exit it stays folded ("${a.prompt?.says}", ${a.prompt?.w} px)`);
// (both taps in the page; the game lets a second one through after 600 ms, and a slow machine needs longer than that to draw the key: so the clock reads 300 ms for it)
a = await ev(async () => {
  const g = window.__game, t = performance.now(), next = () => new Promise((r) => setTimeout(r, 10));
  document.querySelector('.street-prompt').click(); g.sendHud();
  while (!document.querySelector('.tbtn.auto') && performance.now() - t < 3000) await next();
  const key = document.querySelector('.tbtn.auto'), ms = Math.round(performance.now() - t); performance.now = () => t + 300; key?.click(); delete performance.now;
  const twice = g.autoDriving; await new Promise((r) => setTimeout(r, 700)); if (!twice) key?.click();
  const later = g.autoDriving; g.setAutoDrive(false);
  return { route: !!g.routeTarget, gone: !document.querySelector('.street-prompt'), ms, twice, later };
});
ok(a.route && a.gone && !a.twice && a.later, `a tap starts the route and Auto-drive's key takes its place; a double tap (300 ms; the key drawn after ${a.ms} ms) does not switch that on (${a.twice}), a tap later does (${a.later})`);

console.log('the window itself');
await ev(() => { hm.freeway('I-405 North', 9000, 65); hm.hold(true); });
const corner = () => ev(() => window.__game.settings.corner), seen = [];
for (let i = 0; i < 3; i++) { await p.locator('.corner').tap({ timeout: 8000 }).catch(() => {}); await sleep(200); seen.push(await corner()); if (seen.at(-1) === 'off') break; }
ok(seen.join() === 'sky,map,sky', `taps on it: ${seen.join(', ')} (never off)`);
await ev(() => { const g = window.__game; for (let i = 0; i < 3 && g.settings.corner !== 'off'; i++) g.cycleCorner(); }); await sleep(5200);
a = await ev(() => ({ off: window.__game.settings.corner, key: (() => { const b = document.querySelector('.mapbtn')?.getBoundingClientRect(); return !!b && b.right > innerWidth - 40 && getComputedStyle(document.querySelector('.mapbtn')).visibility === 'visible'; })() }));
ok(a.off === 'off' && a.key, `turned off it stays off, with a Map key in its corner (${a.key})`);
if (a.key) { await p.locator('.mapbtn').tap(); await sleep(300); }
ok((await corner()) === 'map' && (await look()).map, 'the key brings the map back');
// past 100 mph the map stands aside, so the key (and a tap from the sky) says when it comes; under 90 it is there
const said = () => ev(() => [...document.querySelectorAll('.notices *')].filter((e) => !e.children.length && e.checkVisibility()).map((e) => e.textContent).join(' | '));
for (const [from, sel] of [['off', '.mapbtn'], ['sky', '.corner']]) {
  if (from === 'sky') await sleep(21000);      // (the same hint is not said twice within 20 s: notices.ts)
  await at(120); await ev((w) => window.__game.setCorner(w), from); await sleep(400); await p.locator(sel).tap({ timeout: 8000 }).catch(() => {}); await sleep(300);
  let text = await said(); for (let i = 0; i < 12 && !/shows under 90/.test(text); i++) { await sleep(250); text = await said(); }   // (a slow picture)
  const up = (await look()).map, w = await corner(), slow = await at(80);
  ok(w === 'map' && !up && /shows under 90/.test(text) && slow.map, `turned on from ${from} at 120 mph it says when it comes ("${text}"), and at ${slow.mph} mph it is there (${slow.map})`);
}

console.log('Pursuit');
await ev(() => { hm.hold(false); window.__game.quitToMenu(); }); await p.waitForSelector('.overlay.menu');
await start(/Pursuit/); await sleep(1500);
a = await ev(() => ({ map: hm.map(), heat: document.querySelector('.app').dataset.heat }));
ok(!a.map && !!a.heat, `the heat box has the corner, as before (heat ${a.heat}, the map ${a.map ? 'up' : 'hidden'})`);
// (held only once the first patrol car is on your tail: it comes 2.6 s into the chase, but a car in its place holds it back a third of a second
// at a time, and in 2 starts of 60 it was not there yet at 3.25 s: no rear view, and the two checks of it below failed)
a = await ev(() => { const g = window.__game; g.skipIntro?.(); g.fastForward(3, { throttle: 1 }, 45); for (let i = 0; i < 50 && g.pur.tail < 0; i++) g.fastForward(0.1, { throttle: 1 }, 45); hm.hold(true); return { tail: Math.round(g.pur.tail), t: +g.pur.t.toFixed(1), cops: g.traffic.cops.length }; }); await sleep(600);
ok(a.tail > 0, `the first patrol car is on your tail (${a.tail} m behind, ${a.t} s into the chase, ${a.cops} on the road)`);
for (const corner of ['map', 'sky', 'off']) { await ev((c) => window.__game.setCorner(c), corner); await sleep(500); await tidy(`Pursuit, the window ${corner}`, { column: false }); }
// the police radio's line hangs under the rear view, in a car with its speed on its own dash too (this one: its speed box is short and
// the rear view stands lower; until 2026-12-28 the line lay on it), a line of one row and one of two (made-up updates, so that they stand still)
for (const [rows, line] of [['one row', 'SWAT One: SWAT wall, far left.'], ['two rows', "Unit 12: Suspect isn't stopping. Send backup."]]) {
  await ev((line) => { const g = window.__game, hud = g.radioHud ??= g.ev.hud; g.ev.hud = (h) => hud({ ...h, pursuit: { ...h.pursuit, radio: line } }); g.sendHud(); }, line);
  a = await ev(() => { const r = document.querySelector('.heat-radio'); return { rear: hm.rear(), line: !!r && !r.hidden && r.getBoundingClientRect().height }; });
  ok(a.rear && a.line > 20, `the police on your tail and a radio line of ${rows}: both are up (${JSON.stringify(a)})`);
  await tidy(`Pursuit, the radio's line under the rear view, ${rows}`, { column: false });
}
await ev(() => { const g = window.__game; g.ev.hud = g.radioHud; delete g.radioHud; g.sendHud(); });
// the road's sign shows for 8 s after a new road: with the window off too it keeps clear of the heat box, and there is no Map key
{
  const bad = [];
  for (const corner of ['map', 'off']) for (const s of PHONES) {
    await ev((c) => window.__game.setCorner(c), corner); await size(s); await sleep(250);
    const r = await ev((safe) => {
      const g = window.__game, R = document.querySelector('.hud'), key = document.querySelector('.mapbtn'), at = s => { const q = document.querySelector(s).getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); };
      g.sendHud(); R.setAttribute('data-road-new', ''); hm.settle(); hm.rear(); g.sendHud(); R.setAttribute('data-road-new', ''); hm.settle();   // (the rear view measures again with the sign up, as it does twice a second)
     
      const out = { sign: hm.root().sign, clash: hm.clashes(safe), key: !!key && key.getBoundingClientRect().width > 0, road: at('.hud-road'), heat: at('.hud-heat') };
      g.rearAt = -1e9; const v = g.rearPlace(innerWidth, innerHeight, innerHeight > innerWidth); out.rear = [v.x, v.top, v.x + v.w, v.top + v.h].map(Math.round); g.rearAt = -1e9;
      R.removeAttribute('data-road-new'); return out;
    }, s[2]);
    const at = `${s[0]}x${s[1]}, ${corner}`;
    if (!r.sign) bad.push(`${at}: no road sign`); if (r.key) bad.push(`${at}: a Map key`); if (r.clash.length) bad.push(`${at}: ${r.clash.join(', ')}`);
    if (s[0] > s[1] && r.rear[1] > r.heat[1]) bad.push(`${at}: the rear view is pushed down to ${r.rear[1]}`);
    if (s[0] === 852 || s[0] === 393 && s[1] === 739) console.log(`        ${at}: sign ${r.road}, heat ${r.heat}, rear view ${r.rear}`);
  }
  ok(!bad.length, `Pursuit with a new road's sign up: no Map key, the sign clear of the heat box${bad.length ? ': ' + bad.join('; ') : ''}`);
}
await ev(() => window.__game.setCorner('map'));
// Heat 5 with a SWAT wall called (a made-up update, so that it stands still): its tab and the radio's line, on every phone
await ev(() => {
  const g = window.__game, hud = g.ev.hud; window.__hud = hud;
  g.ev.hud = (h) => hud({ ...h, pursuit: { ...h.pursuit, heat: 5, wall: 4, radio: 'SWAT One: SWAT wall, far left.' } }); g.sendHud();
});
await sleep(600);
a = await ev(() => { const e = document.querySelector('.hud-swat'), r = document.querySelector('.heat-radio'); return { heat: document.querySelector('.app').dataset.heat, tab: !!e && !e.hidden && e.innerText.replace(/\s+/g, ' ').trim(), radio: !!r && !r.hidden && r.innerText.trim() }; });
ok(a.heat === '5' && a.tab === 'SWAT 4 s' && !!a.radio, `a wall called at Heat 5: the tab is up (${JSON.stringify(a)})`);
await tidy('Pursuit, Heat 5, a wall called', { column: false });
// the run ends with the tab up (the game's last word about it): the next Free Drive has no police and no tab
a = await ev(() => { const g = window.__game, up = !document.querySelector('.hud-swat').hidden; g.ev.hud = window.__hud; g.testHold = g.paused = false; g.quitToMenu(); return up; });

console.log('an outing\'s result, and Cops & Robbers');
await p.waitForSelector('.overlay.menu');
await start(/Free Drive/); await sleep(1500);
b = await ev(() => { window.__game.sendHud(); const e = document.querySelector('.hud-swat'); return !!e && !e.hidden; });
ok(a && !b, `the SWAT tab, up as the run ended (${a}), is gone in the next Free Drive (${b ? 'STILL THERE' : 'gone'})`);
await ev(() => { const g = window.__game, q = g.city.graph.locate(-5727.8, -8812.43, 1.5686); g.setCam('cockpit'); g.camBlend = 1; g.traffic.cars.length = 0; g.placeCar(q.path, q.s, q.path.laneOf(q.d), 0); g.fastForward(0.3); g.sendHud(); });
await p.waitForSelector('[data-nearby-activity]');
a = await ev(() => { const g = window.__game; g.joinActivity(g.nearbyActivity.id); g.receipt = { view: { ...g.outing.view(g.phys), phase: 'complete', reward: 60 }, until: g.time + 900 }; g.outing = undefined; hm.hold(true); return !!g.activity; });
await p.waitForSelector('.activity-result'); await sleep(600);
// (the road's name counts as new all the while: it shows for its 8 s whatever else is up)
await ev(() => { const g = window.__game, hud = g.ev.hud; let n = 0; window.__hud = hud; g.ev.hud = (h) => hud({ ...h, road: n++ % 2 ? 'East Katella Avenue' : 'East Gene Autry Way' }); });
await tidy("an outing's result", { column: false }); await ev(() => { window.__game.ev.hud = window.__hud; });
await ev(() => { const g = window.__game; hm.hold(false); g.exitActivity(); g.startTag(); g.fastForward(2, {}, 10); g.sendHud(); }); await p.waitForSelector('.tag-hud'); await sleep(4600); await ev(() => hm.hold(true));
a = await look(); ok(a.map, 'a round of Cops & Robbers keeps the map');
await tidy('Cops & Robbers', { column: false });
await ev(() => window.__game.setCorner('off')); await sleep(500); await tidy('Cops & Robbers, the window off', { column: false }); await ev(() => window.__game.setCorner('map'));
await ev(() => { const g = window.__game; hm.hold(false); g.tag.rules.t = 89.4; g.tag.manual = 70; g.fastForward(1.5, {}, 9); g.sendHud(); g.tag.result && (g.tag.result.left = 900); hm.hold(true); }); await p.waitForSelector('.tag-result'); await sleep(600);
await tidy("the round's result", { column: false });
ok(!errors.length, `no page errors${errors.length ? ': ' + errors.join('; ') : ''}`);

await browser.close();
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
