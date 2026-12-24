// Luna in the built game with her switch on: her lace arms on every wheel, straight and turned, and herself in both venues
// (by the car as she gets out, walking, seated, from the front). 390 x 844, a wallet that owns her.
//   node tests/luna-build.mjs <folder>  then
//   GAME_HTML=<folder>/dist/top-speed-ultra.html node tests/luna-game-shoot.mjs --out=<folder> [--part=drive|lot57|stoppage|schefller] [--cars=a,b] [--quality=high] [--time=day] [--tag=] [--who=luna|chad]
// (--who=chad, 2026-12-23: the same places with Chad, for his hands and watch; his ownership is the test pack's)
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { venueBrowser } from './venue-browser.mjs';
import { fresh } from '../src/ultra/rules.ts';
const arg = (k, d) => process.argv.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = resolve(arg('out', 'tests/out/luna')), GAME = resolve(process.env.GAME_HTML ?? 'dist/top-speed-ultra.html'), quality = arg('quality', 'high'), time = arg('time', 'day'), tag = arg('tag', ''), who = arg('who', 'luna'), parts = arg('part', 'drive,lot57,stoppage').split(',');
const cars = arg('cars', 'rossini-gt,rossini-brio,rossini-corsa,vela-e,oc-hyper,rossini-scarlatta').split(','); mkdirSync(OUT, { recursive: true });
const browser = await venueBrowser(); let bad = 0; const t0 = Date.now(), say = (o) => console.log(Math.round((Date.now() - t0) / 1000) + ' s', JSON.stringify(o));
async function open(query) {
  const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), pg = await cx.newPage(); pg.setDefaultTimeout(900000);
  pg.on('pageerror', (e) => { bad++; console.log('pageerror', String(e).slice(0, 300)); });
  pg.on('console', (m) => { if (m.type() === 'error' && /shader|program|THREE/i.test(m.text())) { bad++; console.log('console', m.text().slice(0, 900)); } });
  await pg.addInitScript(([l, s]) => {
    localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'luna-check', email: '', since: Date.now() })); const k = 'oc.ultra.sandbox.v1';
    for (const x of [k, k + '.luna-check']) localStorage.setItem(x, JSON.stringify(l)); localStorage.setItem(k + '.eligibility', JSON.stringify({ age: 18, country: 'US' })); localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true }));
    localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('lot57.seen', '1');
  }, [{ ...fresh(Date.now() - 60000), owned: ['luna'] }, { quality, style: quality === 'low' ? 'retro' : 'standard', qualityChosen: true, v: 9, adaptive: false, density: 'none', time, weather: 'clear', handling: 0.35, character: who, packTest: true, presentation: who === 'chad' ? 'm' : 'f', start: 'I-405 North' }]);
  const u = pathToFileURL(GAME); for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v); await pg.goto(u.href); return { cx, pg };
}
const shot = (pg, n) => pg.screenshot({ path: join(OUT, n + tag + '.png'), timeout: 900000 });
try {
  if (parts.includes('drive')) {
    const { cx, pg } = await open({});
    await pg.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { polling: 500 });
    await pg.evaluate(() => window.__game.start('free', 'I-405 North', null, { explicitStart: true }).catch(() => {})); await pg.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 500 });
    await pg.addStyleTag({ content: '.overlay, .touch, .hud-touch, .hud, .toast, .notice { visibility: hidden !important; }' });
    for (const c of cars) {
      const i = await pg.evaluate((c) => { const g = window.__game; g.setPaused(false); g.skipIntro?.(); g.car.configure({ ...g.car.config, car: c }); g.setCam('cockpit'); g.fastForward(4, {}, 28); g.setPaused(true); const a = g.car.arms; let lace = 0, skin = 0; a.group.traverse((o) => { if (o.isMesh && o.material.map?.image?.width === 256) { if (o.name === 'skin') skin++; else lace++; } }); return { car: g.car.config.car, character: g.settings.character, lace, skin, arms: a.stats }; }, c);
      if (i.car !== c || i.character !== 'luna' || i.lace !== 1 || i.skin !== 1) bad++; // (her hands are drawn as the skin under the lace is)
      for (const [pose, d] of [['straight', 0], ['left', 0.25]]) { await pg.evaluate((d) => { window.__game.phys.delta = d; }, d); const f = await pg.evaluate(() => window.__game.frames); await pg.waitForFunction((t) => window.__game.frames >= t && window.__game.camBlend >= 1, f + 10); await shot(pg, `drive-${c}-${pose}`); }
      say(i);
    }
    await cx.close();
  }
  for (const v of ['lot57', 'stoppage']) if (parts.includes(v)) {
    const { cx, pg } = await open({ venue: v, stills: '1' });
    await pg.waitForFunction(() => window.__onfootError || (window.__game?.venue()?.phase === 'foot' && window.__onfoot?.ready), null, { polling: 500 });
    const err = await pg.evaluate(() => window.__onfootError ?? null); if (err) throw new Error(err);
    await pg.addStyleTag({ content: '#onfoot-host *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
    const c = await pg.evaluate(() => { const o = window.__onfoot, x = o.cast(); return { avatar: x.avatar, choice: x.choice, crowd: x.pool.includes('luna'), you: x.you, actions: o.actions() }; }); if (c.avatar !== who || (who === 'luna' && c.crowd)) bad++; say({ v, ...c });
    // from a fixed place round her: degrees from her own facing, metres off, camera height, height looked at
    const at = async (name, deg, d, up, ty) => { await pg.evaluate(([deg, d, up, ty]) => { const o = window.__onfoot, p = o.pos(), a = (p.heading ?? p.yaw ?? 0) + (deg * Math.PI) / 180, y = p.y ?? 0; o.view('third'); o.camera([p.x - Math.sin(a) * d, y + up, p.z - Math.cos(a) * d, p.x, y + ty, p.z]); for (let i = 0; i < 3; i++) o.render(); }, [deg, d, up, ty]); await pg.waitForTimeout(900); await shot(pg, `${v}-${name}`); };
    await pg.evaluate(() => { const o = window.__onfoot; o.view('third'); o.sim(2.5); }); await at('by-the-car', 205, 3.6, 1.5, 0.92); await at('hand-left', 292, 1.25, 1.05, 0.82); await at('hand-right', 152, 1.35, 1.1, 0.95); await pg.evaluate(() => window.__onfoot.camera(null)); await pg.waitForTimeout(900); await shot(pg, `${v}-play`);
    // walking: the page's own frames, called one by one 1/15 s apart with the W key down, then held, so the picture is her in her stride
    for (const k of [0, 1]) { const w = await pg.evaluate(async (k) => { const o = window.__onfoot, raf = window.requestAnimationFrame, held = [], key = (t) => window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyW', key: 'w', bubbles: true }));
        window.requestAnimationFrame = (f) => held.push(f); await new Promise((r) => setTimeout(r, 700)); window.__go = () => { key('keyup'); window.requestAnimationFrame = raf; for (const f of held) raf(f); };
        const cam = () => { const p = o.pos(), a = (p.heading ?? p.yaw ?? 0) + 250 * Math.PI / 180, y = p.y ?? 0; o.camera([p.x - Math.sin(a) * 3.6, y + 1.2, p.z - Math.cos(a) * 3.6, p.x, y + 0.9, p.z]); }, was = o.pos();
        o.view('third'); cam(); key('keydown'); let ts = performance.now(), frames = 0; for (let i = 0; i < 14 + k * 4; i++) { const fs = held.splice(0); ts += 66; for (const f of fs) { f(ts); frames++; } cam(); }
        for (const f of held.splice(0)) f(ts += 66); const is = o.pos(); return { frames, walked: +Math.hypot(is.x - was.x, is.z - was.z).toFixed(2) }; }, k);
      say({ v, ...w }); if (w.walked < 0.3) bad++; await pg.waitForTimeout(500); await shot(pg, `${v}-walk${k}`); await pg.evaluate(() => window.__go()); }
    // (her emotes, on the same clips everybody uses: a cheer, a dance, a clap, a drink)
    if (v === 'stoppage') { await pg.evaluate(() => { const o = window.__onfoot; o.camera(null); o.sim(1.5); });
      for (const [c, s] of [['cheer', 0.7], ['two-step', 1.3], ['clap', 0.8], ['drink', 1.1]]) { const ok = await pg.evaluate(([c, s]) => { const o = window.__onfoot, r = o.clipYou(c, 40); o.sim(s); return r; }, [c, s]); if (!ok) bad++; await at('emote-' + c, 205, 3, 1.35, 0.95); }
      await pg.evaluate(() => { const o = window.__onfoot; o.camera(null); o.clipYou('shake', 0.1); o.sim(1); }); }
    const s = await pg.evaluate(() => { const o = window.__onfoot, L = (typeof o.seats === 'function' ? o.seats() : o.seats) ?? []; o.camera(null); for (const s of L) { const a = s.approach ?? s; if (a?.x == null || s.taken) continue; o.go(a.x, a.z); if (!o.actions().includes('Sit')) continue; const r = o.press ? o.press('Sit') : o.act(); if (r?.did === 'sit') { o.sim(3, false, true); return { seat: s.id, kind: s.kind, sitting: o.pos().sitting }; } } return { none: L.length }; }); say({ v, ...s }); if (s.none !== undefined) bad++;
    else { await at('seat-front', 215, 2.4, 1.35, 0.8); await at('seat-side', 270, 2.4, 1.25, 0.8); await at('seat-hands', 205, 1.3, 1.45, 0.72); }
    await cx.close();
  }
  // (2026-12-23) The Schefller's roof: standing at its bar, a drink in hand, on a daybed
  if (parts.includes('schefller')) {
    const { cx, pg } = await open({ venue: 'lot57', stills: '1' });
    await pg.waitForFunction(() => window.__onfootError || (window.__game?.venue()?.phase === 'foot' && window.__onfoot?.ready), null, { polling: 500 });
    await pg.addStyleTag({ content: '#onfoot-host *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
    const at = async (name, deg, d, up, ty) => { await pg.evaluate(([deg, d, up, ty]) => { const o = window.__onfoot, p = o.pos(), a = (p.heading ?? p.yaw ?? 0) + (deg * Math.PI) / 180, y = o.schefller().y; o.view('third'); o.camera([p.x - Math.sin(a) * d, y + up, p.z - Math.cos(a) * d, p.x, y + ty, p.z]); for (let i = 0; i < 3; i++) o.render(); }, [deg, d, up, ty]); await pg.waitForTimeout(900); await shot(pg, `schefller-${name}`); };
    const press = (l) => pg.evaluate((l) => { const b = [...document.querySelectorAll('#onfoot-host #act, #onfoot-host #act2')].find((x) => x.textContent.trim() === l) ?? [...(document.querySelector('#onfoot-host')?.shadowRoot?.querySelectorAll('#act, #act2') ?? [])].find((x) => x.textContent.trim() === l); b?.click(); return !!b; }, l);
    const go = (what) => pg.evaluate((w) => { const o = window.__onfoot, t = o.schefllerTest, p = w === 'bar' ? t.bar() : t.seat(w); t.put('R', p.x, p.z); o.sim(1.5); return { p, acts: o.actions(), id: o.schefller().id }; }, what);
    const b = await go('bar'); say(b); if (b.id !== 'R') bad++; await at('bar', 205, 3.2, 1.5, 0.95);
    if (await press('Order')) { await pg.evaluate(() => { const q = (s) => document.querySelector('#onfoot-host ' + s) ?? document.querySelector('#onfoot-host')?.shadowRoot?.querySelector(s); q('#menuItems button')?.click(); for (let i = 0; i < 60; i++) window.__onfoot.sim(0.5); }); await press('Pick up'); await pg.evaluate(() => window.__onfoot.sim(2)); say({ held: await pg.evaluate(() => window.__onfoot.stats().holding) }); await at('drink', 205, 2.4, 1.45, 1.05); await at('drink-hand', 190, 1.2, 1.4, 1.1); }
    // (2026-12-24: the roof's bar has no counter of its own to order at; a glass carried up from downstairs, in the hand at that bar)
    else { const held = await pg.evaluate(() => { const o = window.__onfoot, h = o.hold('horchata'); o.sim(1); return h; }); say({ held }); if (held !== 'horchata') bad++; await at('drink', 205, 2.4, 1.45, 1.05); await at('drink-hand', 190, 1.2, 1.4, 1.1); await pg.evaluate(() => window.__onfoot.hold(null)); }
    const d = await go('daybeds'); say(d); if (!(await press('Sit'))) bad++; await pg.evaluate(() => window.__onfoot.sim(3)); await at('daybed', 215, 2.6, 1.4, 0.7); await at('daybed-hands', 205, 1.4, 1.5, 0.65);
    await cx.close();
  }
} finally { await browser.close(); }
console.log(bad ? `FAILED: ${bad}` : 'all checks passed'); process.exit(bad ? 1 : 0);
