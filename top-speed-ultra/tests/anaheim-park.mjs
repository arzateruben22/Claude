// node tests/anaheim-park.mjs [frozen/top-speed-ultra.html]
// Free Drive on the local streets. Compare the last parked WebGL frame with what Chromium
// actually composites while the venue loads, including the change of parent and stylesheet.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const out = process.env.PARK_OUT || 'tests/out/r5/park';
const wide = process.argv.includes('--wide');
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: wide ? { width: 1440, height: 810 } : { width: 375, height: 780 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(1200000);
const errors = [];
const results = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true,
    start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
});

async function visit(id, link, s, lane) {
  console.log('Visiting', id);
  await page.evaluate(async ({ link, s, lane }) => {
    const g = window.__game;
    await g.warmIdle();
    if (!g.inAnaheim || g.mode !== 'free' || g.settings.quality !== 'low') throw Error('Expected Free Drive in Anaheim on Low');
    g.setCam('cockpit');
    g.camBlend = 1;
    g.traffic.reseed(7);
    g.placeCar(g.city.graph.links[link].path(), s, lane, 3);
    g.stream(300);
    g.fastForward(.55, { steer: .22 });
    g.input.clear();
    g.stream(300);
    const cv = g.renderer.domElement;
    const pose = () => [g.phys.x, g.phys.z, g.phys.psi];
    window.parkCheck = { cv, parent: cv.parentNode, css: cv.style.cssText, pose };
    // Capture in the same input event as the real Park button, before the React handler.
    document.addEventListener('click', function capture(e) {
      if (!e.target.closest('.venue-prompt')) return;
      window.parkCheck.before = pose();
      document.removeEventListener('click', capture, true);
    }, true);
    if (!g.localVenue()) throw Error('Approach outside the venue prompt');
    if (link===880 && (Math.abs(g.phys.x+5102.95)>1 || Math.abs(g.phys.z+8321.17)>1))
      throw Error('Approach missed the reserved bay');
  }, { link, s, lane });
  await page.tap('.venue-prompt');
  await page.waitForSelector('.venue-park .getout');
  const parked = await page.evaluate(async () => {
    const g = window.__game, t = window.parkCheck, n = g.frames;
    while (g.frames === n) await new Promise(requestAnimationFrame);
    const image = t.cv.toDataURL('image/jpeg', .8);
    const state = { image, id: g.venue().id, phase: g.venue().phase, before: t.before, stopped: t.pose(), speed: g.phys.vx };
    // Observe both directions, including a veil set and cleared between slow
    // software frames. Count requested blackouts separately from the real pixels.
    const audit = t.audit = { blackouts: 0, fades: 0, surfaces: 0, caption: false, sizes: 0 };
    const observer = t.observer = new MutationObserver(() => {
      const veil = document.querySelector('[data-veil]');
      if (veil?.style.opacity === '1') audit.blackouts = 1;
    });
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'], childList: true });
    const cv = t.cv;
    t.sizes = new MutationObserver(records => { audit.sizes += records.length; });
    t.sizes.observe(cv, { attributeFilter: ['width','height'] });
    const animate = Element.prototype.animate;
    t.restore = () => { Element.prototype.animate = animate; };
    Element.prototype.animate = function (keys, options) {
      if (this.hasAttribute('data-arrival')) {
        audit.surfaces++;
        if (keys.some(k => Number(k.opacity) === 0)) audit.fades++;
      }
      const anim = animate.call(this, keys, options);
      if (this.hasAttribute('data-arrival') && options?.direction === 'reverse') {
        // Sample the last opaque compositor frame before the app takes the canvas back.
        anim.pause();
        anim.currentTime = options.duration - 1;
        t.reverse = anim;
      }
      return anim;
    };
    // Get out immediately after that render, before another drive frame can be presented.
    document.querySelector('.venue-park .getout').click();
    // Force a dimension mismatch synchronously, before the venue promise can
    // resolve, so fast machines exercise the same resize path as a rotation.
    const w = g.applied.w;
    g.applied.w = 0;
    window.dispatchEvent(new Event('resize'));
    if (g.applied.w !== 0) throw Error('Parked buffer cleared while drive loop held');
    g.applied.w = w;
    return state;
  });
  const file = name => resolve(out, id + '-' + name + '.jpg');
  writeFileSync(file('parked'), Buffer.from(parked.image.split(',')[1], 'base64'));
  const screen = await page.screenshot({ type: 'jpeg', quality: 80, path: file('loading') });
  assert.equal(parked.id, id);
  assert.equal(parked.phase, 'parked');
  assert.equal(parked.speed, 0);
  assert.deepEqual(parked.stopped, parked.before);
  await page.evaluate(() => {
    const g = window.__game, layer = document.querySelector('[data-arrival]'), t = window.parkCheck;
    if (g.venue()?.phase !== 'leaving' || layer?.querySelector('canvas') !== t.cv || g.raf ||
        !layer.querySelector('[role=status]')?.textContent.includes(g.venue().name)) throw Error('Missing parked view during loading');
    t.audit.caption = layer.querySelector('[role=status]').getBoundingClientRect().height > 2;
  });
  const compare = frame => page.evaluate(async images => {
    const canvas = document.createElement('canvas');
    canvas.width = 48; canvas.height = 100;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const [a, b] = await Promise.all(images.map(async src => {
      const image = new Image();
      image.src = src; await image.decode();
      ctx.drawImage(image, 0, 0, 48, 100);
      // Exclude the new status caption. A solid backing colour must fail too.
      const data = ctx.getImageData(1, 4, 46, 76).data;
      const y = [];
      for (let i = 0; i < data.length; i += 4) y.push((data[i] + 2 * data[i + 1] + data[i + 2]) / 4);
      return y;
    }));
    const mean = values => values.reduce((sum, v) => sum + v, 0) / values.length, avg = mean(b);
    return { error: mean(a.map((v, i) => Math.abs(v - b[i]))), contrast: Math.sqrt(mean(b.map(y => (y - avg) ** 2))) };
  }, [parked.image, 'data:image/jpeg;base64,' + frame.toString('base64')]);
  const loading = await compare(screen);
  console.log(id, 'loading frame', loading);
  assert.ok(loading.error < 10 && loading.contrast > 8, 'Parked view changed or went blank');
  await page.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase !== 'leaving');
  const ready = await page.evaluate(() => {
    const g = window.__game, t = window.parkCheck, o = window.__onfoot;
    if (window.__onfootError) throw Error(window.__onfootError);
    if (!o?.ready || !o.frames || g.venue()?.phase !== 'foot' || document.querySelector('[data-arrival]') ||
        t.cv.parentNode !== t.parent || t.cv.style.cssText !== t.css || g.raf) throw Error('Incomplete reveal');
    return { pose: t.pose(), frames: g.frames, nearCar: o.actions().includes('Drive') };
  });
  assert.deepEqual(ready.pose, parked.before);
  await page.waitForSelector('#onfoot-host #loading', { state: 'hidden' });
  await page.screenshot({ type: 'jpeg', quality: 80, path: file('foot') });
  if (!ready.nearCar) {
    await page.tap('#onfoot-host #car');
    await page.waitForFunction(() => window.__onfoot.pos().moving || window.__onfoot.actions().includes('Drive'));
    await page.evaluate(() => window.__onfoot.sim(90, true, true));
  }
  await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
  await page.waitForFunction(() => window.parkCheck.reverse || !window.__game.venue());
  if (await page.evaluate(() => !!window.parkCheck.reverse)) {
    const returning = await compare(await page.screenshot({ type: 'jpeg', quality: 80, path: file('reverse') }));
    console.log(id, 'returning frame', returning);
    assert.ok(returning.error < 10 && returning.contrast > 8, 'Drive view went blank during return');
    await page.evaluate(() => window.parkCheck.reverse.play());
  }
  await page.waitForFunction(n => {
    const g = window.__game, veil = document.querySelector('[data-veil]');
    return !g.venue() && !window.__onfoot && !document.querySelector('#onfoot-host') && g.frames >= n + 2 &&
      (!veil || Number(getComputedStyle(veil).opacity) === 0);
  }, ready.frames);
  const resumed = await page.evaluate(() => {
    const g = window.__game, t = window.parkCheck, rect = t.cv.getBoundingClientRect();
    if (t.cv !== g.renderer.domElement || t.cv.parentElement !== t.parent || rect.width < 370 || rect.height < 760 ||
        !g.inAnaheim || g.cam !== 'cockpit' || !g.raf || g.renderer.getContext().isContextLost()) throw Error('Cockpit not restored');
    t.observer.disconnect(); t.sizes.disconnect(); t.restore();
    return { pose: t.pose(), audit: { ...t.audit, reverse: !!t.reverse } };
  });
  console.log(id, JSON.stringify(resumed.audit));
  results.push(resumed.audit);
  await page.screenshot({ type: 'jpeg', quality: 80, path: file('return') });
  assert.ok(Math.hypot(...resumed.pose.map((v, i) => v - parked.before[i])) < .02, JSON.stringify({ resumed, before: parked.before }));
  assert.deepEqual(errors, []);
  console.log('PASS', id, 'park in place, loading view, on foot, Drive at', resumed.pose.map(n => n.toFixed(3)).join(', '));
}

try {
  await page.goto(pathToFileURL(resolve(process.argv[2] || process.env.GAME_HTML || 'dist/top-speed-ultra.html')).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  // Eastbound in the new two-way aisle, rolling up beside the reserved bay.
  await visit('lot57', 880, 58, 1);
  await visit('stoppage', 745, 152, 1);
  for (const r of results) {
    assert.equal(r.blackouts, 0, 'black curtain on local return');
    assert.equal(r.fades, 0, 'opacity fade across renderers');
    assert.equal(r.caption, false, 'loading card over the road');
    assert.equal(r.sizes, 0, 'stationary backing buffer was cleared');
    assert.equal(r.surfaces, 2, 'one crossing in each direction');
    assert.ok(r.reverse, 'missing return surface');
  }
  for (const cam of ['hood', 'chase', 'free', 'cinematic']) {
    const actual = await page.evaluate(async name => {
      const g = window.__game;
      g.setCam(name);
      if (!g.arriveVenue() || !await g.drive()) throw Error('Park / Drive failed');
      return [g.cam, g.input.freeLook];
    }, cam);
    assert.deepEqual(actual, [cam, cam === 'free']);
  }
} finally { await browser.close(); }
