// The drive's light on foot: Get out keeps the sky, the sun's height and the lamps of the drive, whatever the time of day
// is set to (2026-12-28: on Sunset the walk stood in the night of 19:30 while the drive had its purple evening).
//   node tests/walk-light.mjs [dist/top-speed-ultra.html] [--times=day,sunset,night] [--quality=low,ultra]
//        [--venues=lot57,stoppage] [--inside] [--out=dir] [--measure]
// The game's build, Get out at both Anaheim venues. It holds the drive's light (Environment.reading) against the walk's
// (__onfoot.light) and the two pictures of the swap, each in the same pose, then follows the sky while the walk's own look
// comes up, and counts the programs linked from the swap on. --inside also walks into The Schefller. --measure: no verdict.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { venueBrowser } from './venue-browser.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, flag = (k) => process.argv.includes('--' + k);
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html', out = arg('out', 'tests/out/walk-light');
const times = arg('times', 'day,sunset,night').split(','), looks = arg('quality', 'low,ultra').split(','), venues = arg('venues', 'lot57,stoppage').split(',');
// degrees of the sun's height and compass, the share of daylight and of the city's glow, the picture's mean brightness at the
// swap (0..255), and how far the open sky's colour may move from the swap to the walk's own look (mean of the three channels)
const ALT = 0.2, AZ = 0.5, DAY = 0.02, LUMA = 8, SKY = 14;
const AT = { lot57: [880, 58, 1], stoppage: [745, 152, 1] }, GX = -5100, GZ = -8350;
mkdirSync(out, { recursive: true });
let failed = 0; const log = [];
const say = (ok, what, how) => { if (!ok && !flag('measure')) failed++; console.log(`${flag('measure') ? '    ' : ok ? 'PASS' : 'FAIL'}  ${what}  ${how}`); };

const browser = await venueBrowser();
try {
  for (const quality of looks) for (const time of times) for (const venue of venues) {   // (a page each: the walk back to the car takes minutes on a software GPU)
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(900000); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(({ quality, time }) => {
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality, style: quality === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time, weather: 'clear' }));
      localStorage.setItem('tsu.ownerCar', 'rossini-gt');
      localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
      const raf = requestAnimationFrame.bind(window), W = 390, H = 844;
      const copy = (cv) => { const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); c.getContext('2d', { willReadFrequently: true }).drawImage(cv, 0, 0, W, H); return c; };
      // the mean brightness of the whole picture and the mean colour of its top (the open sky on foot)
      window.__mean = (c, h = H) => { const d = c.getContext('2d').getImageData(0, 0, W, h).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k]; return m.map((v) => +(v / (d.length / 4)).toFixed(1)); };
      window.requestAnimationFrame = (cb) => raf((t) => {
        const g = window.__game, f0 = g?.frames, w0 = window.__onfoot?.frames; cb(t);
        const s = window.__swap, x = g?.crossing; if (!s || s.walk || !x) return;
        if (!x.presented && x.progress >= 0.54 - 1e-6 && g.frames !== f0) { s.drive = copy(g.renderer.domElement); s.driveLight = g.env.reading(); s.beams = g.car.beams[0]?.visible ?? false; }
        else if (x.presented && s.drive && window.__onfoot && window.__onfoot.frames !== w0) { s.walk = copy(document.getElementById('view')); s.walkLight = window.__onfoot.light(); }
      });
      window.__copy = copy;
    }, { quality, time });
    await page.goto(pathToFileURL(resolve(html)).href);
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
    await page.evaluate(() => window.__game.start('free', undefined, null, { explicitStart: true }));
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
    const name = `${venue} ${quality} ${time}`, file = resolve(out, name.replaceAll(' ', '-'));
    await page.evaluate(async ([link, s, lane]) => {
      const g = window.__game; await g.warmIdle(); g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
      g.placeCar(g.city.graph.links[link].path(), s, lane, 3); g.stream(300); g.fastForward(.55, { steer: .22 }); g.input.clear(); g.stream(300);
      for (let i = 0; i < 40 && g.phys.vx > 1.95; i++) g.fastForward(.02, { brake: 1 }); g.input.clear();
      if (!g.localVenue()) throw Error('Approach outside the venue prompt'); window.__swap = {};
    }, AT[venue]);
    await page.waitForSelector('.venue-prompt:not(.street-prompt)');
    await page.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
    await page.waitForSelector('.venue-park .getout'); await page.waitForFunction(() => window.__onfoot, null, { polling: 1000 });
    await page.evaluate(async () => { for (let i = 0; i < 90; i++) await new Promise(requestAnimationFrame); });
    await page.screenshot({ type: 'jpeg', quality: 85, path: file + '-1-seat.jpg' });
    await page.evaluate(() => document.querySelector('.venue-park .getout').click());
    await page.waitForFunction(() => window.__game.venue()?.phase === 'foot' && window.__swap.walk);
    const r = await page.evaluate(async (early) => {
      const s = window.__swap, view = document.getElementById('view'), x = window.__game.crossing, sky = [];
      // looking up the lot at the open sky, the camera still: its colour while the walk's own look comes up
      const p = window.__onfoot.camera(), q = p.p ?? p; window.__onfoot.camera([q[0] ?? q.x, 1.7, q[1] ?? q.z, (q[0] ?? q.x) - 6, 6.2, (q[1] ?? q.z) + 1]);
      for (let i = 0; i < 400; i++) { await new Promise(requestAnimationFrame); const k = window.__game.crossing?.sky ?? 0; sky.push([+k.toFixed(2), window.__mean(window.__copy(view), 240)]); if (k <= 0 && i > 3) break; }
      for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame);
      sky.push(['end', window.__mean(window.__copy(view), 240)]);
      const both = Object.assign(document.createElement('canvas'), { width: 790, height: 844 }), c = both.getContext('2d'); c.drawImage(s.drive, 0, 0); c.drawImage(s.walk, 400, 0);
      return { drive: s.driveLight, beams: s.beams, walk: s.walkLight, end: window.__onfoot.light(), luma: [s.drive, s.walk].map((i) => window.__mean(i)), sky: [sky.find((v) => v[0] <= early) ?? sky[1], sky.at(-1)], swap: both.toDataURL('image/jpeg', 0.85).split(',')[1] };
    }, quality === 'low' ? 1 : 0.15);   // (High and Ultra lift the darks of the whole picture at the swap, the sky with them: from where that is gone)
    writeFileSync(file + '-2-swap.jpg', Buffer.from(r.swap, 'base64')); delete r.swap;
    await page.screenshot({ type: 'jpeg', quality: 85, path: file + '-3-sky.jpg' });
    await page.evaluate(async () => { window.__onfoot.camera(null); for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame); });
    await page.screenshot({ type: 'jpeg', quality: 85, path: file + '-4-walk.jpg' });
    const d = r.drive, w = r.walk, near = (a, b, e) => Math.abs(a - b) <= e, mean = (a) => (a[0] + a[1] + a[2]) / 3, off = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;
    say(near(d.alt, w.alt, ALT) && near(((d.az - w.az) % 360 + 540) % 360, 180, AZ), name + ': the sun', `height ${d.alt} | ${w.alt}, compass ${d.az} | ${w.az} degrees (drive | walk)`);
    say(near(d.daylight, w.daylight, DAY) && near(d.city, w.city, DAY), name + ': daylight and the city glow', `${d.daylight} | ${w.daylight}, ${d.city} | ${w.city}; neon ${w.neon}, headlamps in the drive ${r.beams}`);
    console.log(`      drive ${JSON.stringify(d)}\n      walk  ${JSON.stringify({ ...w, programs: undefined })}`);
    say(near(mean(r.luma[0]), mean(r.luma[1]), LUMA), name + ': brightness at the swap', `${mean(r.luma[0]).toFixed(1)} | ${mean(r.luma[1]).toFixed(1)}`);
    say(off(r.sky[0][1], r.sky[1][1]) <= SKY, name + ': the open sky after the swap', `${JSON.stringify(r.sky[0])} to ${JSON.stringify(r.sky[1])}, off ${off(r.sky[0][1], r.sky[1][1]).toFixed(1)}`);
    const more = r.end.programs.slice(); for (const p of w.programs) { const i = more.indexOf(p); if (i >= 0) more.splice(i, 1); }
    // (the guests' own shader is made when the first of them walks up, a while after the swap: so before this test too)
    say(!more.filter((p) => p !== 'guest').length, name + ': programs from the swap on', `${w.programs.length}${more.length ? ', then ' + more.join(', ') : ', none after it'}`);
    if (venue === 'lot57' && flag('inside')) {
      await page.evaluate(([x, z]) => window.__onfoot.go(x, z), [GX - 20, GZ - 86.4]); await page.waitForFunction(() => window.__onfoot.schefller()?.built, null, { polling: 300 });
      await page.evaluate(async () => { for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame); }); await page.screenshot({ type: 'jpeg', quality: 85, path: file + '-5-schefller-door.jpg' });
      await page.evaluate(([x, z]) => window.__onfoot.tap(x, z), [GX - 20, GZ - 92.6]); await page.waitForFunction(() => window.__onfoot.schefller().id === 'L', null, { polling: 300 });
      const l = await page.evaluate(async ([gx, gz]) => { for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame); const o = window.__onfoot; o.camera([gx - 26, 1.6, gz - 99, gx - 21, 1.7, gz - 88]); for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); return o.light(); }, [GX, GZ]);
      await page.screenshot({ type: 'jpeg', quality: 85, path: file + '-6-schefller-in.jpg' });
      say(near(d.alt, l.alt, ALT) && near(d.daylight, l.daylight, DAY), name + ': in The Schefller', `sun ${l.alt}, daylight ${l.daylight}`);
    }
    const own = await page.evaluate(async () => { const o = window.__onfoot; o.setClock('Sat', 21); for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame); return o.light(); });
    say(own.alt < -20 && own.daylight === 0, name + ': a clock set on foot has its own sun', `Saturday 21:00, ${own.alt} degrees, daylight ${own.daylight}`);
    log.push({ name, ...r });
    say(errors.length === 0, `${name}: no page errors`, errors.slice(0, 2).join('; ')); await page.close();
  }
} finally { await browser.close(); }
writeFileSync(resolve(out, `log-${looks.join('-')}-${times.join('-')}.json`), JSON.stringify(log, null, 1));
if (failed) { console.log(`${failed} FAILED`); process.exitCode = 1; } else if (!flag('measure')) console.log('PASS walk-light');
