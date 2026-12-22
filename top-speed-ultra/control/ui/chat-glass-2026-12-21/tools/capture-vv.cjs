// Vega & Vinnie's: the talk with a clean view of the speaker (the game's own placement puts the camera into a seated
// guest's head on the patio): talk to the guest with the fewest neighbours, then step back 1.5 m in first person to a
// spot with no other guest on the line of sight, and turn to centre them. node capture-vv.cjs [p|l]
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const DIST = '/tmp/claude-0/s/578810119474/scratchpad/glass/dist';
const OUT = '/home/user/Claude/top-speed-ultra/control/ui/chat-glass-2026-12-21/assets';
const META = '/tmp/claude-0/s/578810119474/scratchpad/glass/setup/meta.json';
const VP = { p: { width: 390, height: 844 }, l: { width: 844, height: 390 } };
const HIDE = 'body > *:not(#view) { display: none !important; }';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const saveMeta = (k, v) => { let m = {}; try { m = JSON.parse(fs.readFileSync(META, 'utf8')); } catch {} m[k] = v; fs.writeFileSync(META, JSON.stringify(m, null, 1)); };
const shapes = process.argv[2] ? [process.argv[2]] : ['p', 'l'];
const hours = process.argv[3] ? [[process.argv[3] === '12' ? 'bright' : 'night', Number(process.argv[3])]] : [['night', 21], ['bright', 12]];
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    for (const s of shapes) for (const [when, hour] of hours) {
      const name = `vv-${when}-${s}`;
      const page = await browser.newPage({ viewport: VP[s], deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      page.setDefaultTimeout(1200000);
      page.on('pageerror', (e) => log('pageerror', e.message));
      await page.addInitScript(() => { let seed = 99173; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); });
      await page.goto(pathToFileURL(DIST + '/sportsbar/sportsbar.html').href + `?quality=low&day=Sat&hour=${hour}&hint=0`);
      await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 1000, timeout: 1200000 });
      const r = await page.evaluate(({ hour, outdoor }) => {
        const o = window.__onfoot; o.hint(false); o.freeze(true);
        o.pose('door'); const a = o.pos(); o.pose('patio'); const b = o.pos();
        if (hour !== 21) o.setClock('Sat', hour);
        o.stepFrames(4, 1 / 30);
        const du = b.u - a.u, dv = b.v - a.v, dx = b.x - a.x, dz = b.z - a.z;
        const th = Math.atan2(dz, dx) - Math.atan2(dv, du);
        const toG = (u, v) => { const ru = u - a.u, rv = v - a.v; return [a.x + ru * Math.cos(th) - rv * Math.sin(th), a.z + ru * Math.sin(th) + rv * Math.cos(th)]; };
        const all = o.npcs().filter((n) => n.kind === 'guest' && n.mode === 'live' && !n.hidden);
        const nb = (n) => all.filter((m) => m !== n && Math.hypot(m.u - n.u, m.v - n.v) < 1.6).length;
        const sits = (n) => (/sit/.test(String(n.action)) ? 1 : 0);
        let cands = all.filter((n) => !outdoor || !n.indoor).sort((p, q) => sits(p) - sits(q) || nb(p) - nb(q) || p.dist - q.dist);
        const tried = [];
        for (const n of cands.slice(0, 14)) {
          document.getElementById('talkClose')?.click(); o.stepFrames(2, 1 / 30);
          const r = o.interact(n.id, 'talk', { place: true, outcome: 'accept', force: true });
          if (!(r?.accepted && document.getElementById('chips').classList.contains('on'))) { tried.push([n.name, 'no talk']); continue; }
          const me = o.pos(), sp = o.npcs().find((m) => m.id === n.id), sg = toG(sp.u, sp.v);
          const others = o.npcs().filter((m) => m.id !== n.id && m.mode === 'live' && !m.hidden);
          const base = Math.atan2(me.z - sg[1], me.x - sg[0]);
          o.view('first');
          let spot = null;
          for (const d of [0, 25, -25, 50, -50, 75, -75]) {
            const ang = base + d * Math.PI / 180, tx = sg[0] + Math.cos(ang) * 1.5, tz = sg[1] + Math.sin(ang) * 1.5;
            const w = o.go(tx, tz); if (!w || Math.hypot(w.x - tx, w.z - tz) > 0.25) continue;
            const p = o.pos(); // segment you -> speaker in frame coords
            const clear = others.every((m) => { const ax = p.u, ay = p.v, bx = sp.u, by = sp.v; const t = Math.max(0, Math.min(1, ((m.u - ax) * (bx - ax) + (m.v - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); return Math.hypot(m.u - (ax + t * (bx - ax)), m.v - (ay + t * (by - ay))) > 0.55; });
            if (clear) { spot = d; break; }
          }
          if (spot === null || !document.getElementById('chips').classList.contains('on')) { tried.push([n.name, 'no clear spot']); continue; }
          let best = null;
          const err = (y) => { o.look(y, -5); o.stepFrames(1, 1 / 30); const p = o.project(sp.u, sp.v, 1.5); return p.front ? Math.abs(p.x - innerWidth / 2) : 1e9; };
          for (let y = 0; y < 360; y += 10) { const e = err(y); if (!best || e < best.e) best = { y, e }; }
          for (let y = best.y - 9; y <= best.y + 9; y++) { const e = err(y); if (e < best.e) best = { y, e }; }
          o.look(best.y, -5); o.stepFrames(2, 1 / 30);
          if (!document.getElementById('chips').classList.contains('on')) { tried.push([n.name, 'talk ended']); continue; }
          const cap = document.getElementById('caption'), who = cap.querySelector('b')?.textContent ?? '';
          const head = o.project(sp.u, sp.v, 1.6);
          const far = others.map((m) => ({ name: m.name, p: o.project(m.u, m.v, 1.6), d: Math.hypot(m.u - sp.u, m.v - sp.v) })).filter((m) => m.p.front && m.p.x > 20 && m.p.x < innerWidth - 20 && m.p.y > 60 && m.p.y < innerHeight - 60).slice(0, 8);
          return { who, line: cap.textContent.slice(who.length), answer: document.getElementById('reply0').textContent.replace(/^Answer( · 1)?/, ''), head, spot, yaw: best.y, tried, others: far, bubbles: o.speech().shown, clock: o.clock().label, indoor: sp.indoor };
        }
        return { failed: true, tried };
      }, { hour, outdoor: when === 'bright' });
      log(name, JSON.stringify(r).slice(0, 900));
      if (!r.failed) {
        await page.screenshot({ path: `${OUT}/today-${name}.jpg`, type: 'jpeg', quality: 90 });
        await page.addStyleTag({ content: HIDE });
        const left = await page.evaluate(() => [...document.body.children].filter((e) => e.id !== 'view' && getComputedStyle(e).display !== 'none').map((e) => e.id || e.tagName));
        await page.screenshot({ path: `${OUT}/bg-${name}.jpg`, type: 'jpeg', quality: 90 });
        saveMeta(name, { ...r, stillShown: left, hour, vp: VP[s], how: 'stepped back 1.5 m in first person (capture-vv.cjs)' });
      } else saveMeta(name + '-vv2', r);
      await page.close();
    }
  } finally { await browser.close(); log('closed'); }
})();
