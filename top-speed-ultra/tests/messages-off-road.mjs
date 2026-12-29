// While you drive, no words open over the road, the windscreen or the edges (owner, 2026-12-27, with a picture of Pursuit at Heat 5:
// "The message pop ups are a little distracting when playing, put those elsewhere"): every message is the last line of the top-left card
// (HUD.tsx .hud-msg). This fires every kind of message on five screens and reads the page itself: which words are drawn and where,
// that no card changes its box before, during or after, what the line says, and in which order they have it. About three minutes:
//   node tests/messages-off-road.mjs [--only=393x852,...]     GAME_HTML: another build; MSG_SHOTS: a folder for pictures
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SHOTS = process.env.MSG_SHOTS;
const GAME = pathToFileURL(process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html')).href;
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { if (!c) fails++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${msg}`); return c; };

// ---- the line's turns and the queue's new rules, with no page
const load = async (f) => { const r = await build({ entryPoints: [path.join(ROOT, f)], bundle: true, write: false, format: 'esm', platform: 'neutral' }); return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64')); };
{
  const { turns } = await load('src/ui/messageLine.ts'), len = (s) => s.length, at = (t, w) => turns(t, w, len);
  assert.deepEqual(at('Level 3', 20), ['Level 3']);
  assert.deepEqual(at('Nitro · A burst of speed, right away', 30), ['Nitro', 'A burst of speed, right away']);
  assert.deepEqual(at('Too slow: a unit is on you. Over 150 mph or you\'re busted', 30), ['Too slow: a unit is on you.', 'Over 150 mph or you\'re busted']);
  for (const w of [12, 18, 25]) for (const t of ['OC Club is members only: 5,000 cash for a lifetime entry. Join from the Get out panel', 'Errand: coffee. Take the Harbor Blvd exit · 2:30']) {
    const r = at(t, w); assert.ok(r.every((x) => x.length <= w), `${w}: ${r}`); assert.equal(r.join(' ').replace(/ · /g, ' '), t.replace(/ · /g, ' '), 'no word lost'); }
  const { NoticeQueue } = await load('src/ui/noticeQueue.ts');
  let t = 0, jobs = []; const clock = { now: () => t, set: (fn, ms) => { const j = { fn, at: t + ms }; jobs.push(j); return j; }, clear: (j) => { jobs = jobs.filter((x) => x !== j); } };
  const run = (ms) => { const end = t + ms; for (;;) { const j = jobs.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!j) break; jobs = jobs.filter((x) => x !== j); t = Math.max(t, j.at); j.fn(); } t = end; };
  const q = new NoticeQueue(clock); q.quiet = true; q.pagesOf = (n) => (n.text.includes(' · ') ? 2 : 1);
  q.push('Nitro · A burst of speed', 'info', { prio: 'result', ms: 3600 }); run(10); assert.equal(q.page, 0); run(2450); assert.equal(q.page, 1, 'its detail follows'); assert.ok(q.current); run(2400); assert.equal(q.current, null, 'for the same time');
  q.push('Level 4', 'good'); run(300); assert.equal(q.current?.text, 'Level 4'); q.yieldTo(2); assert.equal(q.current, null, 'the SWAT count has the line');
  q.push('Too slow', 'bad'); run(3000); assert.equal(q.current, null, 'an alert waits for it too'); q.yieldTo(1); run(10); assert.equal(q.current?.text, 'Too slow', 'over the radio an alert shows'); run(2500); assert.equal(q.current, null, 'a reward does not');
  q.yieldTo(0); run(10); assert.equal(q.current?.text, 'Level 4', 'cut short unread, it comes back whole'); run(1500); assert.ok(q.current); run(200); assert.equal(q.current, null);
  console.log('  PASS  the turns of a long message, and who waits for whom');
}

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' });
const SIZES = [[393, 852], [375, 667], [320, 568], [844, 390], [1280, 720]].filter(([w, h]) => !only || only.includes(`${w}x${h}`));

async function open(w, h) {
  const phone = w < 1000, ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.addInitScript(() => {
    if (localStorage.getItem('msg.seeded')) return; localStorage.setItem('msg.seeded', '1');
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', look: 'retro', qualityChosen: true, adaptive: false, owner: true, density: 'light', time: 'day', weather: 'clear' }));
    for (const k of ['retrotbar', 'radial', 'hbslide', 'turn']) localStorage.setItem('tsu.hint.' + k, '1');
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(120000); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e)));
  await p.goto(GAME);
  await p.waitForFunction(() => window.__game?.net && window.__game.inAttract && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 200 });
  await p.evaluate(() => {
    // every word drawn on the page, and whether it is inside a card at the top or a control
    const CARDS = '.hud-tl, .hud-stats, .hud-heat, .hud-speed, .hud-thr, .hud-clock, .hud-compass, .corner', KEYS = '.tbar .tbtn, .touch-steer, .pedal, .touch-shift, .hud-ability, .hud-thrustbtn, .venue-prompt, .activity-guide, .activity-result button, .hud-fps, .hud-compass';
    const shown = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 2) / 2); };
    const desk = () => document.querySelector('.app').dataset.hud === 'desk';
    const homes = () => [...document.querySelectorAll(KEYS + (desk() ? ', ' + CARDS : ', .hud-plate, ' + CARDS))].filter((e) => shown(e) && getComputedStyle(e).display !== 'contents').map((e) => ({ e, b: box(e) }));
    window.mt = {
      stray() {
        const out = [], H = homes(), walk = document.createTreeWalker(document.querySelector('.app'), NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode());) {
          const t = n.textContent.trim(), e = n.parentElement; if (!t || !shown(e) || e.closest('.notice-live, .overlay')) continue;
          const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width < 2 || b.height < 2 || parseFloat(getComputedStyle(e).fontSize) < 2) continue;
          if (b.right < 0 || b.bottom < 0 || b.left > innerWidth || b.top > innerHeight) continue;
          const in1 = e.closest(KEYS + ', .hud-plate'), x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2;      // (the compass's letters ride on the map's rim)
          if (!in1 && !e.closest(CARDS) || !e.closest('.hud-compass') && !H.some((q) => (q.e.contains(e) || q.e.closest('.hud-tl') && e.closest('.hud-tl')) && x > q.b[0] - 1 && x < q.b[2] + 1 && y > q.b[1] - 1 && y < q.b[3] + 1)) out.push(`${t} (${e.className || e.tagName}, ${Math.round(b.left)},${Math.round(b.top)})`);
        }
        return out;
      },
      boxes() { return Object.fromEntries([(desk() ? '.hud-stats' : '.hud-plate'), '.hud-msg', '.tbar', '.hud-heat', '.hud-rear', '.hud-speed', '.touch-steer', '.pedal.gas'].map((s) => { const e = document.querySelector(s); return [s, e && shown(e) ? box(e).join() : '']; })); },
      line() {
        const m = document.querySelector('.hud-msg'), t = [...m.querySelectorAll('.hud-msg-text, .hud-roadname, .hud-drift')].find((e) => e.checkVisibility({ visibilityProperty: true })), cs = t && getComputedStyle(t);
        // the words against the glass behind them, over a white and a black picture (WCAG)
        const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number), lum = (c) => c.slice(0, 3).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
        let ratio = 99; if (t) for (const under of [[255, 255, 255], [0, 0, 0]]) {
          let c = under; for (const e of [m.closest('.hud-plate'), m]) { const b = rgb(getComputedStyle(e).backgroundColor), k = b[3] ?? 1; if (getComputedStyle(e).display !== 'contents' && b.length) c = c.map((v, i) => b[i] * k + v * (1 - k)); }
          const f = rgb(cs.color), l1 = lum(f), l2 = lum(c); ratio = Math.min(ratio, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)); }
        return { kind: m.dataset.kind, text: t?.innerText.replace(/\s+/g, ' ').trim() ?? '', px: t ? parseFloat(cs.fontSize) : 0, ratio: +ratio.toFixed(1), cut: !!t && t.scrollWidth > t.clientWidth + 1, icon: !!m.querySelector('.hud-msg-ico i:not([hidden]) svg'), h: m.offsetHeight, live: [...document.querySelectorAll('.notice-live')].map((e) => e.textContent).join('') };
      },
      // the game's own numbers with some of them set by hand, so that a scene stands still
      say(o) { const g = window.__game, hud = this.hud ??= g.ev.hud; this.o = o; g.ev.hud = (h) => { const q = this.o; hud({ ...h, ...q, pursuit: h.pursuit && { ...h.pursuit, ...(q.pursuit ?? {}) }, bests: { ...h.bests, ...(q.bests ?? {}) } }); }; g.sendHud(); },
    };
  });
  return p;
}
const start = async (p, mode, car, cam) => {
  await p.evaluate(async ([mode, car, cam]) => { const g = window.__game; g.chooseOwnerCar(car); g.applyCarChoice(); await g.start(mode, 'I-405 North', 'medium'); g.setPaused(false); g.skipIntro?.(); g.floorRule = false; g.bests.forgiveUntil = 1e9; g.setCam(cam); g.camBlend = 1; }, [mode, car, cam]);
  await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loading-screen, .loadbar, .pintro'), null, { polling: 200 });
  await p.evaluate(async (mode) => { const g = window.__game;
    if (mode === 'survival') { g.fastForward(3, { throttle: 1 }, 45); Object.defineProperty(g.pur, 'tail', { configurable: true, get: () => 60, set() {} }); }      // (the rear view stays up)
    g.testHold = g.paused = true; g.rearAt = -1e9; window.__notices.clear(); }, mode);
  await p.waitForTimeout(1200); await p.evaluate(() => window.__game.hold(true));      // (the picture stands still too: the page alone is looked at, and quickly)
  await p.waitForTimeout(3200);      // (the first words of a drive are over)
  await p.evaluate(() => { window.__notices.clear(); window.__game.sendHud(); }); await p.waitForTimeout(500);
};

const calm = { said: '', wall: -1, haz: null, bust: 0, left: -1, floorGrace: -1, floorUnder: false, heat: 3, idle: false, losing: -1, flat: 0, nitro: 0, near: -1, escapeLeft: -1, escapeProgress: 0, goal: 'Stay ahead', pilot: null, street: false, block: 0 };
const wall5 = { ...calm, heat: 5, held: 15, worth: 1, wall: 4, haz: { kind: 'block', lanes: '11011', left: true, dist: 400, secs: 6 }, floor: 175 };
const push = (text, tone, o) => ({ push: [text, tone, o] });
// name, what the game says (over `base`), the kind of line and its words (each turn in order)
const PURSUIT = [
  ['the police radio', { hud: { pursuit: { ...calm, said: 'Lost visual. Spread out.' } } }, 'radio', /Lost visual/],
  ['an alert', push("Hold 150+ mph · Too slow: a unit is on you", 'bad'), 'alert', /^Hold 150\+ mph/],
  ['a result', push('Copied', 'good', { prio: 'result' }), 'result', /^Copied$/],
  ['a reward', push('Near miss +120', 'good'), 'reward', /^Near miss \+120$/],
  ['a tip', push('Camera · Hood', 'info'), 'tip', /^Camera/],
  ["a power-up's first words", { power: 'nitro' }, 'power', /^Nitro/],
  ['WRONG WAY', { hud: { wrongWay: true, pursuit: calm } }, 'wrong', /^Wrong way$/],
];
const FREE = [
  ['a reward', push('Achievement: Clean mile', 'good'), 'reward', /^Achievement/],
  ['Rerouting', push('Rerouting', 'info'), 'tip', /^Rerouting$/],
  ['a long line', push('OC Club is members only: 5,000 cash for a lifetime entry. Join from the Get out panel', 'info', { prio: 'result' }), 'result', /^OC Club/],
  ['a drift', { hud: { driftTime: 2.4, driftAngle: -0.55 * 57.3, driftOn: true, bests: { chain: 1240 } } }, 'drift', /^Drift 3\d° 2\.4 s( 1,240)?$/],
  ['WRONG WAY', { hud: { wrongWay: true } }, 'wrong', /^Wrong way$/],
];
async function each(p, at, list, base) {
  await p.evaluate((b) => window.mt.say(b), base); await p.waitForTimeout(300);
  for (const [name, does, kind, words] of list) {
    // at rest, during, and after
    await p.evaluate((b) => { const N = window.__notices; N.clear(); N.lastLow = -1e12; localStorage.removeItem('tsu.powerups.seen'); window.mt.say(b); }, base); await p.waitForTimeout(250);
    const a = await p.evaluate(() => ({ boxes: window.mt.boxes(), line: window.mt.line(), stray: window.mt.stray() }));
    const seen = [], kinds = new Set(), bad = []; let b;
    await p.evaluate(([does, base]) => {
      if (does.hud) window.mt.say({ ...base, ...does.hud, pursuit: { ...(base.pursuit ?? {}), ...(does.hud.pursuit ?? {}) } });
      if (does.push) window.__notices.push(...does.push);
      if (does.power) window.__notices.push('Nitro · A burst of speed', 'info', { prio: 'result', ms: 3600, icon: 'flame', color: '#4fd8ff' });
    }, [does, base]);
    for (let i = 0; i < 70; i++) {
      await p.waitForTimeout(110); await p.evaluate(() => window.__game.sendHud());
      b = await p.evaluate(() => ({ boxes: window.mt.boxes(), line: window.mt.line(), stray: window.mt.stray(), busy: !!window.__notices.current }));
      if (b.line.kind === 'road') { if (seen.length || i > 12) break; continue; }
      kinds.add(b.line.kind); if (seen.at(-1) !== b.line.text) seen.push(b.line.text);
      if (seen.length === 1 && SHOTS && i < 6) await p.screenshot({ path: path.join(SHOTS, `${at}-${name.replace(/\W+/g, '-')}.png`.replaceAll(' ', '-')) });
      if (b.stray.length) bad.push('outside: ' + b.stray); if (JSON.stringify(b.boxes) !== JSON.stringify(a.boxes)) bad.push('moved: ' + Object.keys(a.boxes).filter((k) => a.boxes[k] !== b.boxes[k]).map((k) => `${k} ${a.boxes[k]} -> ${b.boxes[k]}`));
      if (b.line.px < 12) bad.push(`${b.line.px} px`); if (b.line.ratio < 4.5) bad.push(`contrast ${b.line.ratio}`); if (b.line.cut) bad.push(`cut: ${b.line.text}`);
      if (does.hud && i > 4) break;
    }
    await p.evaluate((x) => { window.__notices.clear(); window.mt.say(x); }, base); await p.waitForTimeout(does.hud?.pursuit?.said ? 3300 : 250); await p.evaluate(() => window.__game.sendHud());
    const c = await p.evaluate(() => ({ boxes: window.mt.boxes(), line: window.mt.line() }));
    if (a.stray.length) bad.push('at rest, outside: ' + a.stray); if (JSON.stringify(c.boxes) !== JSON.stringify(a.boxes)) bad.push('moved after');
    if (a.line.kind !== 'road' || !/405/.test(a.line.text)) bad.push(`at rest it says "${a.line.text}"`); if (c.line.kind !== 'road') bad.push(`after it: ${c.line.kind} "${c.line.text}"`);
    if (process.env.MSG_LOG) console.log(JSON.stringify(b));
    ok(!bad.length && kinds.size === 1 && kinds.has(kind) && words.test(seen[0] ?? ''), `${at}: ${name}: ${JSON.stringify(seen)}${bad.length ? ' BAD ' + [...new Set(bad)].slice(0, 4).join(' | ') : ''}${kinds.has(kind) ? '' : ' (' + [...kinds] + ')'}`);
  }
}
try {
  for (const [w, h] of SIZES) {
    const p = await open(w, h), size = `${w}x${h}`;
    for (const [car, cam] of [['oc-hyper', 'cockpit'], ['oc-hyper', 'chase']]) {
      const at = `${size} ${cam}`;
      await start(p, 'survival', car, cam); await each(p, at + ' Pursuit', PURSUIT, { road: 'I-405 North', pursuit: calm });
      // the SWAT wall with a roadblock and the radio at once, and every other message asked for at the same time
      await p.evaluate(([five, calm]) => { const N = window.__notices; N.clear(); window.mt.say({ road: 'I-405 North', pursuit: { ...five, wall: -1, haz: null } }); }, [wall5, calm]); await p.waitForTimeout(400);
      const before = await p.evaluate(() => window.mt.boxes()), rows = [];
      await p.evaluate((five) => { window.mt.say({ road: 'I-405 North', wrongWay: true, driftTime: 1, driftAngle: 30, pursuit: { ...five, said: 'Lost visual. Spread out.' } }); window.__notices.push('Too slow', 'bad'); window.__notices.push('Level 3', 'good'); }, wall5);
      for (const [s, text] of [[4.6, 'SWAT( wall)? left,? 5 s'], [3.4, 'SWAT( wall)? left,? 3 s'], [0.2, 'SWAT( wall)? left,? now']]) {
        await p.evaluate((s) => { window.mt.o.pursuit.wall = s; window.__game.sendHud(); }, s); await p.waitForTimeout(250);
        const r = await p.evaluate(() => ({ line: window.mt.line(), stray: window.mt.stray(), boxes: window.mt.boxes(), lanes: [...document.querySelectorAll('.heat-haz i:not([hidden])')].map((e) => +e.classList.contains('on')).join('') }));
        if (SHOTS && s === 3.4) await p.screenshot({ path: path.join(SHOTS, `${size}-${cam}-swat-wall.png`) });
        rows.push(r.line.kind === 'swat' && new RegExp(`^${text}$`).test(r.line.text) && r.line.icon && r.line.ratio >= 4.5 && !r.line.cut && !r.stray.length && r.lanes === '11011' && JSON.stringify(r.boxes) === JSON.stringify(before) || JSON.stringify([r, before]));
      }
      ok(rows.every((r) => r === true), `${at}: the SWAT wall has the line over everything else and counts down, the lanes are shut, nothing moves ${rows.filter((r) => r !== true)[0] ?? ''}`);
      await p.evaluate(() => { window.mt.o.pursuit.wall = -1; window.mt.o.pursuit.said = ''; window.__game.sendHud(); }); await p.waitForTimeout(400); await p.evaluate(() => window.__game.sendHud());
      const next = await p.evaluate(() => window.mt.line()); ok(next.kind === 'alert' && /^Too slow/.test(next.text) && /Too slow/.test(next.live), `${at}: past the wall the alert that waited has it ("${next.text}"; read out: "${next.live}")`);
      await p.evaluate(() => { const g = window.__game; g.hold(false); g.testHold = g.paused = false; g.ev.hud = window.mt.hud; window.mt.hud = undefined; delete g.pur.tail; g.pur.tail = -1; window.__notices.clear(); g.quitToMenu(); }); await p.waitForSelector('.overlay.menu');
    }
    await start(p, 'free', 'rossini-gt', 'chase');
    await each(p, size + ' Free Drive', FREE, { road: 'I-405 North' });
    // the game's own rule for the lanes: the far left one is shut from the wall's call until you are past it
    ok(!p.errs.length, `${size}: no page errors ${p.errs[0] ?? ''}`);
    await p.context().close();
  }
} catch (e) { fails++; console.log('FAIL', e.stack.slice(0, 900)); }
await browser.close();
console.log(fails ? `FAIL ${fails}` : 'PASS messages-off-road'); process.exit(fails ? 1 : 0);
