// Probe the driving game near the V&V court: the floating origin, the car's root vs physics, links near the lot.
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const HTML = process.argv[2];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(1800000);
await page.addInitScript(() => { localStorage.setItem('tsu.settings', JSON.stringify({ v: 7, quality: 'low', style: 'retro', look: 'ultra', adaptive: false, qualityChosen: true, start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear' })); localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] })); });
await page.goto(pathToFileURL(path.resolve(HTML)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: 'Start run', exact: true }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
const r = await page.evaluate(async () => {
  const g = window.__game; await g.warmIdle();
  g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
  g.placeCar(g.city.graph.links[745].path(), 152, 1, 3);
  g.stream(300); g.fastForward(.55, { steer: .22 }); g.input.clear(); g.stream(300);
  const rp = g.car.root.position;
  const near = [];
  g.city.graph.links.forEach((l, i) => {
    const p = l.path(); let best = 1e9, bs = 0;
    for (let s = 0; s <= p.len; s += 2) { const a = p.at(s, 0); const d = Math.hypot(a.x + 6620, a.z + 9385); if (d < best) { best = d; bs = s; } }
    if (best < 45) { const a = p.at(0, 0), b = p.at(p.len, 0); near.push({ i, label: l.label, len: +p.len.toFixed(1), lanes: l.lanes, width: l.width, best: +best.toFixed(1), at: bs, from: [+a.x.toFixed(1), +a.z.toFixed(1), +a.y.toFixed(2)], to: [+b.x.toFixed(1), +b.z.toFixed(1)] }); }
  });
  return { phys: [g.phys.x, g.phys.y, g.phys.z], root: [rp.x, rp.y, rp.z], near, venue: g.localVenue() ? Object.keys(g.localVenue()) : null };
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
