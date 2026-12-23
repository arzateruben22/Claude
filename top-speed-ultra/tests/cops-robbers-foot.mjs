// node tests/cops-robbers-foot.mjs [dist/top-speed-ultra.html] [--size=390x844] [--time=day] [--style=standard] [--frames]
// Cops & Robbers on foot at Diamond Boulevard, in the game itself (owner-refs/briefs/cops-robbers-pov-2026-12-21.md,
// "Build plan" 6 to 8), headless: a round as the Robber from the seat, out of the car, the chase, the bag popped, taken
// and won back, the stash, back in the car, the round's end. Watched by the one-drive guard (no loading screen, veil,
// fade or placement). Checks: first person the whole way; the clock keeps running through the step out and the step in,
// on whichever page draws; the computer gets out of its own car, walks only where it is free and never through a guest;
// your lob reaches it and only it; three splashes on you pop the bag and roles swap; the stash is once; nobody banks on
// foot; the splash count carries into the car; the result shows on foot and in the car and pays once; no overlap of the
// round's strip and buttons with the page's own; the chase's draw calls. With --frames: pictures at deviceScaleFactor 2
// in control/ui/cops-robbers-2026-12-21/pov/.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { guardJourney } from './one-drive-guard.mjs';
import { open, close, ROOT } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const flag = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const game = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html');
const FRAMES = process.argv.includes('--frames'), size = flag('size', '390x844'), time = flag('time', 'day'), OUT = path.join(ROOT, 'control', 'ui', 'cops-robbers-2026-12-21', 'pov');
mkdirSync(OUT, { recursive: true });
let bad = 0; const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'BAD '} ${text}`); };
const { page, errors } = await open({ game, dpr: FRAMES ? 2 : 1, landscape: size === '844x390', settings: { quality: 'low', style: flag('style', 'standard'), time } });

const boxes = () => {
  const host = document.querySelector('#onfoot-host'), R = (e) => e.getBoundingClientRect();
  const shown = (e) => { const b = R(e), c = getComputedStyle(e); return b.width > 0 && b.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05; };
  const mine = [...host.querySelectorAll('[data-tag-foot], [data-tag-splash], [data-tag-foot-result], [data-tag-foot-line]')].filter(shown);
  const theirs = [...host.querySelectorAll('button')].filter((e) => shown(e) && !e.closest('[hidden]')).concat(mine), hits = new Set();
  const name = (e) => e.id || Object.keys(e.dataset)[0] || e.className;
  for (const m of mine) for (const o of theirs) { if (m === o || m.contains(o) || o.contains(m)) continue; const a = R(m), b = R(o); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) hits.add([name(m), name(o)].sort().join(' x ')); }
  return { hits: [...hits], clipped: mine.filter((m) => { const a = R(m); return a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight; }).map(name), text: host.innerText.replace(/\s+/g, ' ') };
};
const said = [];
const shot = async (name, n = 3) => {
  await page.evaluate(async (n) => { const o = window.__onfoot; o.still(true); const f = o.frames; while (o.frames < f + n) await new Promise(requestAnimationFrame); }, n);
  const b = await page.evaluate(boxes); said.push(b.text);
  check(!b.hits.length && !b.clipped.length, `${name}: the round's strip and buttons overlap nothing${b.hits.length ? ' (' + b.hits.join(', ') + ')' : ''}${b.clipped.length ? ' CLIPPED ' + b.clipped.join(', ') : ''}`);
  if (FRAMES) { await page.screenshot({ path: path.join(OUT, `${name}-${size}-${time}.png`) }); console.log('     frame', name); }
};
try {
  await page.evaluate(async () => { await window.__game.start('free', 'Anaheim: Diamond Boulevard', null, { explicitStart: true }); });
  await page.waitForFunction(() => !document.querySelector('.loading-screen,.loadbar') && window.__game.inAnaheim, null, { timeout: 900000 });
  await page.evaluate(() => { const g = window.__game; g.setCam('chase'); g.camBlend = 1; });
  await page.evaluate(guardJourney);
  const start = await page.evaluate(async () => {
    const g = window.__game; g.tagFirst = 0;
    const ok = g.startTag() && g.arriveVenue();
    window.__ev = []; const te = g.tagEvent; g.tagEvent = function (e) { window.__ev.push(e.kind + (e.why ? ':' + e.why : '')); return te.call(this, e); };
    return { ok, cam: g.cam };
  });
  check(start.ok && start.cam === 'cockpit', `a round from the seat, parked at the lot (${start.cam})`);

  // out: the clock against the frames of whichever page draws
  const out = await page.evaluate(async () => {
    const g = window.__game, r = g.tag.rules, seen = []; let on = true, last = performance.now(), t = r.t, worst = 0;
    const clock = (async () => { while (on) { await new Promise((f) => setTimeout(f, 250)); const now = performance.now(), T = g.tag?.rules.t ?? t; seen.push([+(now - last).toFixed(0), +(T - t).toFixed(3), g.raf ? 'drive' : 'walk']); if (T === t) worst++; else worst = 0; window.__stall = Math.max(window.__stall ?? 0, worst); last = now; t = T; } })();
    const t0 = r.t, ok = await g.getOut(), t1 = r.t; on = false; await clock;
    const o = window.__onfoot; return { ok, ran: +(t1 - t0).toFixed(2), stall: window.__stall, seen: seen.slice(0, 60), view: o.view(), drive: !!g.raf, count: g.tag.paint.count };
  });
  check(out.ok && !out.drive, 'out of the car, on foot');
  check(out.ran > 0.5, `the clock ran through the step out (${out.ran} s of the round)`);
  check(out.view === 'first', 'first person, and the view switch does nothing in a round');
  const first = await page.evaluate(async () => { const o = window.__onfoot, f = o.frames; while (o.frames < f + 8) await new Promise(requestAnimationFrame); const c = o.chase(), y = o.yourCar().stall; return { ...c, visible: getComputedStyle(document.querySelector('#viewBtn')).display, act: o.actions(), car: Math.hypot(c.x - y.x, c.z - y.z) }; });
  check(first.visible === 'none' && first.worn > 0.5, `the mitt is up (${first.worn.toFixed(2)}), no view switch`);
  check(await page.evaluate(() => window.__onfoot.fanGate('', false)) === false, 'Chad\'s Fan Club is off while the round is on');
  check(await page.evaluate(() => { const s = window.__onfoot.schefller(); return s.barred && !s.built; }), 'The Schefller\'s doors stay shut while the round is on, and nothing is built behind them');
  await page.evaluate(() => { const o = window.__onfoot, c = o.chase(), p = o.pos(); o.look(Math.atan2(c.x - p.x, c.z - p.z) * 180 / Math.PI, -4); });
  await shot('foot-out');

  // walking counts toward the round's credits as driving does, and standing about stops counting after TAG.PLAYED_S
  const played = await page.evaluate(() => { const g = window.__game, o = window.__onfoot, r = g.tag.rules, run = (s) => { const m = g.tag.manual, t = r.t; for (let i = 0; i < s * 30; i++) { o.sim(1 / 30); g.footForward(1 / 30); } return [g.tag.manual - m, r.t - t]; };
    const v = g.tag.visit, keep = [r.t, v.t]; v.active = 10; const on = run(1); v.active = 0; const idle = run(1); v.active = 10; return { on, idle, keep }; });
  check(played.on[0] > 0.9 * played.on[1] && played.on[1] > 0.5 && played.idle[0] === 0, `on foot, your own play counts toward the 60 s (${played.on[0].toFixed(1)} s of ${played.on[1].toFixed(1)}; standing about ${played.idle[0]})`);

  // the computer gets out of its car and comes; you walk to meet it, stepped together
  const chase = await page.evaluate(async () => {
    const g = window.__game, o = window.__onfoot, r = g.tag.rules, P = g.tag.paint, out = { free: true, guest: 99, phases: [], cash0: [...r.cash] };
    const see = () => { const c = o.chase(); if (c.phase !== out.phases[out.phases.length - 1]) out.phases.push(c.phase); if (c.phase === 'on') { out.free &&= c.free; out.guest = Math.min(out.guest, c.nearestGuest); } return c; };
    window.__see = see; window.__both = (s, face = true) => { let c; for (let t = 0; t < s - 1e-6; t += 1 / 30) { o.sim(1 / 30); g.footForward(1 / 30); c = see(); if (face && c.phase !== 'drive') { const p = o.pos(); o.look(Math.atan2(c.x - p.x, c.z - p.z) * 180 / Math.PI, -6); } } return c; };
    P.scatter[1] = 40;                               // (its lobs go wide until the scene that needs one)
    o.still(true);
    for (let i = 0; i < 40 && see().away > 6.5; i++) __both(0.5);
    const c = see(), p = o.pos();
    return { ...out, away: c.away, eta: c.eta, tag: g.tag.bot.unit ? 'street' : 'none', from: [p.x, p.z], people: c.people, fair: c.fair, cash: r.cash.map((v, i) => v - out.cash0[i]) };
  });
  check(chase.phases.includes('out') && chase.phases.includes('on'), `the computer gets out of its car and comes on foot (${chase.phases.join(' > ')}, ${chase.eta.toFixed(1)} s after you)`);
  check(chase.free && chase.guest > 0.3, `it walks only where it is free and through nobody (nearest guest ${chase.guest.toFixed(2)} m of ${chase.people})`);
  check(chase.tag === 'none', 'its street car is off the street while it is on foot');
  check(chase.away < 8 && chase.fair, `it is in reach (${chase.away.toFixed(1)} m)`);
  check(chase.cash.every((v) => v === 0), 'nobody banks on foot');
  await shot('foot-chase');
  const calls = await page.evaluate(() => window.__onfoot.chaseCalls());
  console.log('     draw calls', JSON.stringify(calls));
  check(calls.chase <= 12, `the chase adds ${calls.chase} draw calls, every pass (6 meshes)`);

  // your lob
  const lob = await page.evaluate(async () => {
    const g = window.__game, o = window.__onfoot, P = g.tag.paint; P.scatter[0] = 0; g.tag.rules.grace = 0;
    const key = document.querySelector('[data-tag-splash]'), r = key.getBoundingClientRect(), at = { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: r.x + 40, clientY: r.y + 40 };
    const n = P.launched[0], hit = P.landed[0], on = g.tag.onIt;
    key.dispatchEvent(new PointerEvent('pointerdown', at)); key.dispatchEvent(new PointerEvent('pointerup', at));
    __both(0.2); return { launched: P.launched[0] - n, hit, on };
  });
  check(lob.launched === 1, 'one tap, one ball');
  await shot('foot-ball', 1);
  const landed = await page.evaluate((on) => { const g = window.__game; for (let i = 0; i < 30 && g.tag.onIt === on; i++) __both(1 / 30); __both(0.1); return { on: g.tag.onIt - on, ...window.__onfoot.chase() }; }, lob.on);
  check(landed.on === 1 && landed.slow[1] > 0, 'the ball lands on the computer and slows it');
  await shot('foot-splash', 1);

  // three on you: the bag pops, it takes it, you win it back
  const pop = await page.evaluate(async () => {
    const g = window.__game, P = g.tag.paint, r = g.tag.rules; P.scatter[1] = 0; let t = 0;
    for (; t < 30 && !P.bag.on; t += 1 / 30) { r.grace = 0; __both(1 / 30); }
    __both(0.3); return { t, loose: P.bag.on, onMe: g.tag.onMe, holder: r.holder, cash: [...r.cash] };
  });
  check(pop.loose && pop.onMe >= 3, `three splashes on you pop the bag (${pop.onMe} in ${pop.t.toFixed(1)} s)`);
  await shot('foot-pop', 1);
  const swap = await page.evaluate(async () => {
    const g = window.__game, P = g.tag.paint, r = g.tag.rules, o = window.__onfoot; let t = 0;
    for (; t < 12 && r.holder === 0; t += 1 / 30) __both(1 / 30);
    const taken = r.holder === 1, cop = P.bag.on, door = o.yourCar().door; __both(0.7);
    return { taken, t, cop, role: g.tagState().role, drive: o.actions(), text: document.querySelector('[data-tag-foot]').textContent, door };
  });
  check(swap.taken && swap.role === 'cop', `it grabs the bag and you are the Cop (${swap.t.toFixed(1)} s)`);
  await shot('foot-swap', 1);
  const back = await page.evaluate(async () => {
    const g = window.__game, P = g.tag.paint, r = g.tag.rules, o = window.__onfoot; P.scatter[1] = 40; let t = 0, tap = 0; const seen = [];
    for (; t < 45 && r.holder === 1 && o.chase().phase !== 'car'; t += 1 / 30) {
      if ((tap -= 1 / 30) <= 0) { tap = 0.4; const c = o.chase(), to = P.bag.on ? P.bag : c; o.tap(to.x, to.z); if (c.fair) g.tag.visit.round.press(true), g.tag.visit.round.press(false); }
      r.grace = 0; __both(1 / 30);
    }
    return { t, holder: r.holder, phase: o.chase().phase };
  });
  check(back.holder === 0 || back.phase === 'car', back.holder === 0 ? `three splashes and a grab win it back (${back.t.toFixed(1)} s)` : `it got to its car with the bag (${back.t.toFixed(1)} s): the round goes on from yours`);
  if (back.holder === 1) await page.evaluate(() => { const g = window.__game; g.tag.rules.grab(0); g.tag.paint.clear(); });

  // the stash, then the car
  const stash = await page.evaluate(async () => {
    const g = window.__game, r = g.tag.rules, o = window.__onfoot, cash = r.cash[0], left = r.left, t = r.t; let k = 0;
    r.t = Math.min(r.t, 40); const l0 = r.left, t0 = r.t;
    o.tap(r.stash.x, r.stash.z);
    for (; k < 40 && !r.stashTaken; k += 1 / 30) { if (Math.round(k * 30) % 45 === 44) o.tap(r.stash.x, r.stash.z); __both(1 / 30, false); if (!o.pos().moving && k > 1 && Math.round(k * 30) % 15 === 0) o.tap(r.stash.x, r.stash.z); }
    void left; void t; return { taken: r.stashTaken, k, cash: r.cash[0] - cash, clock: +(r.left - l0 + (r.t - t0)).toFixed(3) };
  });
  check(stash.taken && Math.abs(stash.cash - 500) < 1e-6 && Math.abs(stash.clock - 15) < 1e-3, `the stash: +$${stash.cash}, +${stash.clock} s (${stash.k.toFixed(1)} s to reach)`);
  await shot('foot-stash', 1);
  const home = await page.evaluate(async () => {
    const g = window.__game, P = g.tag.paint, r = g.tag.rules, o = window.__onfoot, d = o.yourCar().door; let k = 0;
    o.tap(d.x, d.z);
    for (; k < 40; k += 1 / 30) { __both(1 / 30, false); if (Math.hypot(o.pos().x - d.x, o.pos().z - d.z) < 0.8) break; if (!o.pos().moving) o.tap(d.x, d.z); }
    const act = o.actions(); P.count = 2; const cash = [...r.cash], t0 = r.t;
    o.still(false);
    const pr = o.press('Drive'); for (let i = 0; i < 2400 && g.venue(); i++) await new Promise((f) => setTimeout(f, 50));
    for (let i = 0; i < 600 && g.tag.visit; i++) await new Promise((f) => setTimeout(f, 10));   // (the drive's own next step ends the visit, and sends the computer back to its car)
    const ran = r.t - t0; const cam = g.cam, count = P.count, back = g.tag.back;
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    g.hold(true); g.fastForward(Math.max(0, back) + 0.2, { throttle: 0, brake: 0 });
    return { k, act, did: pr.did, venue: g.venue(), ran, cam, count, back, unit: !!g.tag.bot.unit, cash: r.cash.map((v, i) => v - cash[i]), scatter: [...P.scatter] };
  });
  check(home.act.filter(Boolean).join() === 'Drive' && !!home.did && home.venue === null, `at your car the one thing offered is Drive, and it seats you (${home.k.toFixed(1)} s back)`);
  check(home.ran > 0.3, `the clock ran through the step in (${home.ran.toFixed(2)} s)`);
  check(home.cam === 'cockpit' && home.count === 2, 'still first person, and the splash count came along');
  check(home.back > 0 && home.unit, `the computer went back to its car too: on the street ${home.back.toFixed(1)} s later`);

  // the round's end on foot: the card in front of you, then the car's own with your camera back
  const end = await page.evaluate(async () => {
    const g = window.__game; g.endTag(); g.setCam('chase'); g.hold(false); g.tagFirst = 0;
    const ok = g.startTag() && g.arriveVenue() && await g.getOut(); const r = g.tag.rules, o = window.__onfoot;
    const f = o.frames; while (o.frames < f + 3) await new Promise(requestAnimationFrame);
    const credits = g.progress?.p?.cash ?? null; o.still(true); r.cash[0] = 900; r.t = r.end !== undefined ? r.end - 0.2 : 89.8; for (let i = 0; i < 60 && !g.tag.result; i++) g.footForward(0.25);
    return { ok, result: g.tag.result && { win: g.tag.result.win, credits: g.tag.result.credits }, credits, card: document.querySelector('[data-tag-foot-result]')?.textContent, key: getComputedStyle(document.querySelector('[data-tag-splash]')).display };
  });
  await page.evaluate(async () => { const o = window.__onfoot, f = o.frames; while (o.frames < f + 2) await new Promise(requestAnimationFrame); });
  check(await page.evaluate(() => window.__onfoot.fanGate('', false)) === true, 'and it is back when the round is over');
  check(await page.evaluate(() => { const o = window.__onfoot; o.sim(1 / 30); return o.schefller().barred; }) === false, 'and The Schefller is open again');
  check(end.ok && end.result?.win && /You win/.test(end.card) && end.key === 'none', `the end on foot: ${end.card}`);
  await shot('foot-result', 1);
  const after = await page.evaluate(async () => {
    const g = window.__game, o = window.__onfoot; o.still(false); const view = o.view('third'); o.view('first'); const ok = await g.drive();
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const paid = g.tag?.paid, card = document.querySelector('.tag-result')?.textContent; g.fastForward(9, { throttle: 0, brake: 0 });
    return { ok, view, card, paid, live: !!g.tag, cam: g.cam, ends: window.__ev.filter((e) => e === 'end').length };
  });
  check(after.ok && after.view === 'third' && !!after.card && !after.live && after.ends === 1, `back in the car the result is there with AGAIN, once: ${after.card}`);
  check(after.cam === 'chase', `your own camera is back after the round (${after.cam})`);
  const journey = await page.evaluate(() => window.driveWatch());
  console.log('     journey', JSON.stringify(journey));
  const words = said.join(' ').match(/\b(shoot|gun|kill|weapon|ammo|target|online|multiplayer)\w*/gi);
  check(!words, `no word it may not say${words ? ': ' + words.join(', ') : ''}`);
  check(!errors.length, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
} catch (e) { bad++; console.log('BAD  threw: ' + (e.stack ?? e)); } finally { await close(); }
console.log(bad ? `FAIL ${bad}` : 'PASS'); process.exit(bad ? 1 : 0);
