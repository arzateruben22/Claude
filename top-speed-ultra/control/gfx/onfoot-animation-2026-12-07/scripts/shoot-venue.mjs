// Frames of the bar's own page (a frozen sportsbar.html): you, in third and first person, walking to a seat of each
// kind and sitting (the page's own tap-to-go, stepped a 60th of a second at a time with walkBegin/walkStep), then the
// crowd where it sits, stands, walks, dances and plays, from the page's running loop.
//   node shoot-venue.mjs --page=<sportsbar.html> --out=<dir> [--only=you,crowd] [--quality=low]
// A camera is put 2.9 m from its subject on the side with the clearest line to it (rayHits), so the same subject gets
// the same camera on any build. Before the frames the page's HUD is hidden (it covers the top of the picture).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const require = createRequire(path.resolve(process.cwd(), 'package.json'));
const { chromium } = require('playwright');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const PAGE = path.resolve(arg('page', '')), OUT = path.resolve(arg('out', '.')), ONLY = arg('only', 'you,crowd').split(','), Q = arg('quality', 'low');
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
page.setDefaultTimeout(3600000);
page.on('pageerror', (e) => console.log('pageerror', e.message));
const t0 = Date.now();
await page.goto(pathToFileURL(PAGE).href + `?quality=${Q}&day=Sat&hour=15&hint=0`);
await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500 });
console.log('booted', ((Date.now() - t0) / 1000).toFixed(0), 's');
const H = (js) => page.evaluate(js);
await page.addStyleTag({ content: 'body > *:not(canvas) { opacity: 0 !important; }' });
const CLIP = { x: 130, y: 20, width: 380, height: 370 };
await H("window.__onfoot.setClock('Sat', 15)");
const seats = await H('window.__onfoot.seats()');
const log = {};
const kinds = {};
for (const s of seats) { const k = s.kind + (s.at.includes('patio') ? '-patio' : ''); (kinds[k] ??= []).push(s); }

/** the camera for a subject at (x, z): of the candidates round it, the one whose line to the subject meets the least;
 *  `prefer` (a direction) breaks ties toward a side-on view */
async function pickCam(x, z, ty = 1.05, dist = 3.6, prefer = null) {
  let best = null;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + (prefer ? Math.atan2(prefer[0], prefer[1]) : 0), cx = x + Math.sin(a) * dist, cz = z + Math.cos(a) * dist;
    const hits = await H(`window.__onfoot.rayHits(${cx}, 1.6, ${cz}, ${x + Math.sin(a) * 0.45}, ${ty}, ${z + Math.cos(a) * 0.45})`);
    const score = hits.length * 10 + k * 0.1;
    if (!best || score < best.score) best = { score, cx, cz, k, hits: hits.length };
  }
  await H(`window.__onfoot.camera([${best.cx}, 1.6, ${best.cz}, ${x}, ${ty}, ${z}])`);
  return best;
}

if (ONLY.includes('you')) {
  // one seat of each kind; you start 2.2 m back along the seat's approach line
  const picks = { stool: kinds.stool?.[4], hightop: kinds.hightop?.[0], bench: kinds.bench?.[2], 'picnic-patio': kinds['picnic-patio']?.[0] };
  for (const [kind, s] of Object.entries(picks)) {
    if (!s) continue;
    let cam = null;
    for (const view of ['third', 'first']) {
      const dx = s.approach.x - s.x, dz = s.approach.z - s.z, d = Math.hypot(dx, dz) || 1;
      const from = { x: s.approach.x + (dx / d) * 2.2, z: s.approach.z + (dz / d) * 2.2 };
      await H(`window.__onfoot.walkBegin({ view: '${view}' })`);
      const at = await H(`window.__onfoot.go(${from.x}, ${from.z})`);
      await H(`window.__onfoot.look(${(Math.atan2(-dx, -dz) * 180) / Math.PI}, -4)`);
      if (view === 'third') cam = await pickCam(s.x + dx * 0.5, s.z + dz * 0.5, 1.05, 3.9, [-dz, dx]);
      const tap = await H(`window.__onfoot.tapSeat(${s.id})`);
      const dir = path.join(OUT, `you-${kind}-${view}`); mkdirSync(dir, { recursive: true });
      const rec = []; let sat = -1, n = 0;
      for (let i = 0; i < 90; i++) {
        const r = await H('window.__onfoot.walkStep(6, { read: false })'); const p = await H('window.__onfoot.pos()');
        rec.push({ step: r.step, u: p.u, v: p.v, y: p.y, sitting: p.sitting, camY: r.cam.y, speed: p.speed });
        if (p.sitting !== null && sat < 0) sat = i;
        const near = sat >= 0 || Math.hypot(p.x - s.approach.x, p.z - s.approach.z) < 1.0;
        if (near) { await page.screenshot({ path: path.join(dir, `f${String(n).padStart(3, '0')}.png`), clip: CLIP }); n++; }
        if (sat >= 0 && i - sat >= 22) break;
      }
      if (view === 'third') { await H('window.__onfoot.camera(null)'); await H('window.__onfoot.walkStep(1, { read: false })'); await page.screenshot({ path: path.join(dir, 'chase.png'), clip: CLIP }); }
      log[`you-${kind}-${view}`] = { seat: s, from: at, tap: !!tap, frames: n, satAt: sat, cam, rec };
      console.log(`you ${kind} ${view}: ${n} frames, sat at ${sat}, camera candidate ${cam?.k} (${cam?.hits} in the way)`);
    }
  }
  await H('window.__onfoot.camera(null)'); await H('window.__onfoot.freeze(false)');
}

if (ONLY.includes('crowd')) {
  await H("window.__onfoot.pose('door')");
  await H("window.__onfoot.setClock('Sat', 21)");
  await H('window.__onfoot.fastForward(1)');
  await H('window.__onfoot.buildAll()');
  const f = await H('window.__onfoot.frame()');
  const toG = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]];
  const live = (await H('window.__onfoot.npcs()')).filter((n) => n.kind === 'guest' && !n.hidden);
  console.log('guests', live.length, 'slots', [...new Set(live.map((n) => (n.slot ?? 'none').replace(/[\d.]+/g, '#')))].join(' | '), 'actions', [...new Set(live.map((n) => n.action))].join(','));
  const first = (fn) => live.find(fn) ?? null;
  const WHO = {
    'rail-stool': first((n) => /^rail stool/.test(n.slot ?? '') && !n.walking),
    'high-top': first((n) => /^high-top/.test(n.slot ?? '') && !n.walking),
    'at-the-bar': first((n) => /^bar gap/.test(n.slot ?? '') && !n.walking),
    'pool-watcher': first((n) => /^pool watcher/.test(n.slot ?? '') && !n.walking),
    'darts-watcher': first((n) => /^darts watcher/.test(n.slot ?? '') && !n.walking),
    game: first((n) => n.action === 'game' && !n.walking),
    walking: first((n) => n.walking),
  };
  for (const [name, n] of Object.entries(WHO)) {
    if (!n) { console.log('crowd', name, ': nobody'); log['crowd-' + name] = null; continue; }
    const [x, z] = toG(n.u, n.v);
    await H("window.__onfoot.view('first')");
    const cam = await pickCam(x, z, 1.05, 3.4);
    await H('window.__onfoot.buildAll()');
    await H('window.__onfoot.freeze(false)');
    const dir = path.join(OUT, `crowd-${name}`); mkdirSync(dir, { recursive: true });
    for (let i = 0; i < 8; i++) {
      const f0 = await H('window.__onfoot.frames'); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + 2, { polling: 30 });
      await page.screenshot({ path: path.join(dir, `f${String(i).padStart(3, '0')}.png`), clip: CLIP });
    }
    log['crowd-' + name] = { who: n.name, slot: n.slot, action: n.action, draw: n.draw, u: n.u, v: n.v, cam };
    console.log('crowd', name, n.name, n.slot, n.action, n.draw, `camera candidate ${cam.k} (${cam.hits} in the way)`);
  }
}
writeFileSync(path.join(OUT, 'venue-log.json'), JSON.stringify(log, null, 1));
await browser.close();
