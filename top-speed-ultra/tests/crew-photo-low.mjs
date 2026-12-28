// node tests/crew-photo-low.mjs [dist/top-speed-ultra.html] [--out=picture.png]
// The Crew Arrival group photo on Retro Low, at Vega & Vinnie's (2026-12-27): your parked car marks its own pixels with alpha 0
// there (lot57/retro.ts), and the photo is drawn from the same materials. The PNG that is shared must have no see-through pixel.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.slice(k.length + 3) ?? d, out = arg('out', '');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const ctx = await browser.newContext({ viewport: { width: 393, height: 739 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
await ctx.addInitScript(() => {
  localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [],
    epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: ['crew_arrival'], equipped: { arrival: 'crew_arrival' } }));
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', start: 'I-405 North' }));
  const toBlob = HTMLCanvasElement.prototype.toBlob;   // (what is handed to the share sheet)
  HTMLCanvasElement.prototype.toBlob = function (cb, ...a) { return toBlob.call(this, (b) => { window.__photo = b; cb(b); }, ...a); };
});
const page = await ctx.newPage(); page.setDefaultTimeout(120000);
await page.goto(pathToFileURL(resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html')).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
await page.evaluate(async () => { const g = window.__game; await g.start('free', 'Anaheim: ' + g.venues[0], null, { explicitStart: true }); });
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
await page.evaluate(() => { const g = window.__game; if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); g.placeCar(g.city.graph.links[745].path(), 152, 1, 0); g.stream(300); if (!g.arriveVenue()) throw Error('no park'); g.getOut(); });
await page.waitForFunction(() => window.__onfoot?.ready, null, { polling: 300 });
const look = await page.evaluate(() => { const h = window.__onfoot, y = h.yourCar(); h.go(y.door.x, y.door.z); return h.lookInfo().retro.attached ? 'low' : 'other'; });
if (look !== 'low') { console.log('FAIL the walk is not on Retro Low'); process.exit(1); }
await page.evaluate(() => new Promise((r) => { const t = setInterval(() => { const b = [...document.querySelectorAll('button')].find((x) => /Crew Arrival/.test(x.textContent) && !x.hidden); if (b) { clearInterval(t); b.click(); r(); } }, 100); }));
await page.waitForFunction(() => { const b = [...document.querySelectorAll('#crew-shot button')].find((x) => /Share group photo/.test(x.textContent)); return b && !b.hidden; });
await page.evaluate(() => [...document.querySelectorAll('#crew-shot button')].find((x) => /Share group photo/.test(x.textContent)).click());
await page.waitForFunction(() => window.__photo);
const r = await page.evaluate(async () => {
  const i = await createImageBitmap(window.__photo), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; let holes = 0, bright = 0; for (let k = 0; k < d.length; k += 4) { if (d[k + 3] < 255) holes++; if (d[k] + d[k + 1] + d[k + 2] > 90) bright++; }
  return { holes, bright: bright / (d.length / 4), n: d.length / 4, url: await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(window.__photo); }) };
});
if (out) writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64'));
await browser.close();
const good = r.holes === 0 && r.bright > 0.2;
console.log(`${good ? 'ok  ' : 'FAIL'} the shared group photo on Low is whole: ${r.holes} of ${r.n} pixels see-through, ${(100 * r.bright).toFixed(0)}% of it lit`);
process.exit(good ? 0 : 1);
