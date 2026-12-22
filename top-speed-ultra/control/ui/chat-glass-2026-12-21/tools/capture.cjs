// capture HUD-free and "today" frames of the two venues for the chat-glass study
// node capture.cjs [lot57|vv] [p|l]
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const { resolve } = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const DIST = '/tmp/claude-0/s/578810119474/scratchpad/glass/dist';
const OUT = '/home/user/Claude/top-speed-ultra/control/ui/chat-glass-2026-12-21/assets';
const META = '/tmp/claude-0/s/578810119474/scratchpad/glass/setup/meta.json';
const [whichArg, shapeArg] = process.argv.slice(2);
const venues = whichArg ? [whichArg] : ['lot57', 'vv'];
const shapes = shapeArg ? [shapeArg] : ['p', 'l'];
const VP = { p: { width: 390, height: 844 }, l: { width: 844, height: 390 } };
const HIDE = 'body > *:not(#view) { display: none !important; }';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function readMeta() { try { return JSON.parse(fs.readFileSync(META, 'utf8')); } catch { return {}; } }
function saveMeta(k, v) { const m = readMeta(); m[k] = v; fs.writeFileSync(META, JSON.stringify(m, null, 1)); }

async function prompt(page, v) {
  return page.evaluate((v) => {
    const o = window.__onfoot;
    o.freeze(true);
    if (v === 'lot57') {
      const gs = o.groups();
      for (const g of gs.slice(0, 6)) {
        o.view('first'); o.go(g.x, g.z + 2.4); o.look(180, -4);
        const a = o.press('Join'); o.sim(10, true, true); o.sim(2.4, false, true);
        if (document.getElementById('chips').classList.contains('on')) return { how: 'join', group: g.id, a };
        // let go and try the next
        document.getElementById('talkClose')?.click(); o.stepFrames(3, 1 / 30);
      }
      return { how: 'none', groups: gs.length };
    }
    o.pose('patio'); o.view('first');
    const ns = o.npcs ? o.npcs() : [];
    const near = ns.filter((n) => n.kind === 'guest' && n.mode === 'live' && !n.hidden).sort((a, b) => a.dist - b.dist);
    for (const n of near.slice(0, 12)) {
      const r = o.interact(n.id, 'talk', { place: true, outcome: 'accept', force: true });
      if (r?.accepted && document.getElementById('chips').classList.contains('on')) return { how: 'talk', id: n.id };
    }
    return { how: 'none' };
  }, v);
}

async function info(page, v, p) {
  return page.evaluate(({ v, p }) => {
    const o = window.__onfoot;
    const cap = document.getElementById('caption');
    const who = cap?.querySelector('b')?.textContent ?? '';
    const line = (cap?.textContent ?? '').slice(who.length);
    const r0 = document.getElementById('reply0');
    const answer = r0 ? r0.textContent.replace(/^Answer( · 1)?/, '') : '';
    let head = null, src = '';
    const ns = o.npcs ? o.npcs() : [];
    if (v === 'lot57') {
      const n = ns.find((n) => n.name === who);
      if (n) { const pr = o.project(n.x, (n.y ?? 0) + 1.62, n.z); if (pr) { head = pr; src = 'project(npc x, y+1.62, z)'; } }
    } else {
      const sp = o.speech ? o.speech() : null;
      const n = p.id != null ? ns.find((n) => n.id === p.id) : ns.find((n) => n.name === who);
      if (n) { const pr = o.project(n.u, n.v, 1.62); if (pr && pr.front) { head = { x: pr.x, y: pr.y }; src = 'project(npc u, v, 1.62)'; } }
      return { who, line, answer, head, src, bubbles: sp?.shown ?? null, clock: o.clock ? o.clock() : null };
    }
    return { who, line, answer, head, src, clock: o.clock ? o.clock() : null };
  }, { v, p });
}

async function hiddenCheck(page) {
  return page.evaluate(() => [...document.body.children].filter((e) => e.id !== 'view').filter((e) => { const cs = getComputedStyle(e); return cs.display !== 'none'; }).map((e) => e.id || e.tagName));
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  log('browser up, pid', browser.process ? browser.process()?.pid : '?');
  try {
    for (const v of venues) for (const s of shapes) {
      const vp = VP[s];
      const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      page.setDefaultTimeout(1200000);
      page.on('pageerror', (e) => log('pageerror', e.message));
      await page.addInitScript(() => { let seed = 99173; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); });
      const file = v === 'vv' ? 'sportsbar/sportsbar.html' : 'onfoot/index.html';
      log('open', v, s);
      await page.goto(pathToFileURL(resolve(DIST, file)).href + '?quality=low&day=Sat&hour=21&hint=0');
      await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 1000, timeout: 1200000 });
      const err = await page.evaluate(() => window.__onfootError || null);
      if (err) throw new Error(err);
      log('ready', v, s);
      const tag = v === 'vv' ? 'vv' : 'lot';
      for (const [when, hour] of [['night', 21], ['bright', 12]]) {
        const name = `${tag}-${when}-${s}`;
        try {
          await page.evaluate((h) => { const o = window.__onfoot; o.hint(false); document.getElementById('talkClose')?.click(); o.setClock('Sat', h); o.stepFrames(4, 1 / 30); }, hour);
          const p = await prompt(page, v);
          log(name, 'prompt', JSON.stringify(p).slice(0, 200));
          await page.evaluate(() => window.__onfoot.stepFrames(2, 1 / 30));
          const meta = await info(page, v, p);
          await page.screenshot({ path: `${OUT}/today-${name}.jpg`, type: 'jpeg', quality: 90 });
          await page.addStyleTag({ content: HIDE });
          const left = await hiddenCheck(page);
          await page.screenshot({ path: `${OUT}/bg-${name}.jpg`, type: 'jpeg', quality: 90 });
          await page.evaluate(() => { for (const s of document.querySelectorAll('style')) if (s.textContent.startsWith('body > *:not(#view)')) s.remove(); });
          saveMeta(name, { ...meta, prompt: p, stillShown: left, hour, vp });
          log(name, 'saved', JSON.stringify(meta).slice(0, 300), 'left:', left.join(','));
        } catch (e) { log(name, 'FAILED', e.message); saveMeta(name, { failed: e.message }); }
      }
      await page.close();
    }
  } finally { await browser.close(); log('closed'); }
})();
