// From top-speed-ultra: node control/rovente-back-2026-12-26/drive.mjs base tests/out/rv-before.html
//                      node control/rovente-back-2026-12-26/drive.mjs new dist/top-speed-ultra.html
// Optional: replace new with relit for a separate sweep, append low or high to run one preset.
// In the filenames low means Retro Low and high means Ultra (the actual settings are asserted).
// One real Free Drive, a fixed stretch of the I-405 North and the ordinary chase camera.
// Hold after 60 physics ticks to give each finish the same pose and exact wheel rotation.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { venueBrowser } from '../../tests/venue-browser.mjs';

const [tag, html, only] = process.argv.slice(2);
assert(['base', 'new', 'relit', 'spill'].includes(tag));
assert(!only || only === 'low' || only === 'high');
const out = 'tests/out/gallery/' + tag;
mkdirSync(out, { recursive: true });
const browser = await venueBrowser();
try {
  for (const tier of only ? [only] : ['low', 'high']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const errors = [];
    page.setDefaultTimeout(900_000);
    page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
    page.on('console', e => { if (e.type() === 'error') errors.push(e.text().slice(0, 250)); });
    const quality = tier === 'high' ? 'ultra' : 'low', style = tier === 'high' ? 'standard' : 'retro';
    await page.addInitScript(({ quality, style }) => {
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality, style, qualityChosen: true, adaptive: false, owner: true,
        start: 'I-405 North', density: 'light', time: 'day', weather: 'clear' }));
      localStorage.setItem('tsu.ownerCar', 'rossini-scarlatta');
      localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-12-24', rounds: [] }));
      localStorage.setItem('tsu.hint.retrotbar', '1');
      localStorage.setItem('tsu.hint.radial', '1');
    }, { quality, style });
    console.log(tag, tier, 'starting');
    await page.goto(pathToFileURL(resolve(html)).href);
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
    console.log(tag, tier, 'choosing Free Drive');
    // Dispatch to the game's real menu. Test the rendered chase, not the pointer.
    await page.locator('.mode-cell.free .mode').evaluate(e => e.click());
    await page.waitForFunction(() => document.querySelector('.mode-cell.free .mode')?.getAttribute('aria-checked') === 'true');
    await page.locator('button.go').evaluate(e => e.click());
    console.log(tag, tier, 'waiting for start');
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
    const position = await page.evaluate(() => {
      const g = window.__game;
      const m = g.findMain('I-405 North');
      g.testHold = true;
      g.paused = true;
      g.input.clear();
      g.placeCar(m, 3700, 1, 32);
      const x = g.phys.x, z = g.phys.z;
      g.apLane = 1;
      g.setCam('chase', true);
      g.camBlend = 1;
      for (let i = 0; i < 60; ++i) {
        g.input.update(1 / 120, Math.abs(g.phys.vx));
        g.simulate(1 / 120);
        if (i % 6 === 0) g.stream(1);
      }
      g.car.update(0, 1, g.phys, false, g.time, g.path);
      for (let i = 0; i < 120; ++i) g.updateCamera(1 / 60);
      return { quality: g.settings.quality, style: g.settings.style, car: g.driving, cam: g.cam, factory: g.car.cfg.paint,
        x: g.phys.x, z: g.phys.z, speed: g.phys.vx, distance: Math.hypot(g.phys.x - x, g.phys.z - z) };
    });
    console.log(tag, tier, position);
    assert.equal(position.car, 'rossini-scarlatta');
    assert.equal(position.quality, quality);
    assert.equal(position.style, style);
    assert.equal(position.cam, 'chase');
    assert(position.distance > 14 && position.speed > 28);
    const advance = n => page.evaluate(async count => {
      // Step through the game's own frame callback until it has drawn the requested
      // frames. Leave the last one on screen while Chromium copies the JPEG.
      const g = window.__game, until = g.frames + count;
      cancelAnimationFrame(g.raf);
      while (g.frames < until) {
        const now = await new Promise(requestAnimationFrame);
        g.frame(now);
        cancelAnimationFrame(g.raf);
      }
    }, n);
    for (const time of ['day', 'night']) {
      await page.evaluate(time => { const g = window.__game; g.updateSettings({ ...g.settings, time }); g.syncAtmosphere(true); }, time);
      await advance(5);
      const daylight = await page.evaluate(() => window.__game.env.daylight);
      console.log('daylight', time, daylight);
      assert(time === 'day' ? daylight > 0.8 : daylight < 0.2);
      for (const [name, paint] of Object.entries({ red: position.factory, white: 0xf3f3f0, blue: 0x1454c6, black: 0x111319 })) {
        await page.evaluate(hex => {
          const g = window.__game;
          // Game.configureCar swaps paint on original materials, then reapplies Retro's toon shaders.
          g.style?.unstyle(g.car.root);
          g.car.setPaint(hex);
          if (g.car.exterior.getObjectByName('paint')?.material !== g.car.mats.paint) throw Error('paint failed to bind');
          g.style?.restyle(g.car.root);
        }, paint);
        await advance(2);
        const lighting = await page.evaluate(() => {
          const { car } = window.__game;
          const glow = car.exterior.getObjectByName('ember');
          return {
            headlights: car.lampsOn, glow: glow ? glow.visible && glow.material.visible : null, linked: !!glow && car.ember === glow,
            opacity: glow?.material.opacity, color: glow?.material.color?.getHexString(),
            tail: car.mats.tail.emissiveIntensity, body: car.mats.paint.color.getHexString(),
          };
        });
        const path = out + '/' + [tier, time, name, 'drive.jpg'].join('-');
        await page.screenshot({ path, type: 'jpeg', quality: 90 });
        console.log(path, JSON.stringify(lighting));
        assert(time === 'night' ? lighting.headlights > 0.9 : lighting.headlights < 0.1);
        if (tag !== 'base') assert.equal(lighting.glow, time === 'night', 'Rovente night glow state');
      }
    }
    await page.close();
    assert.deepEqual(errors, []);
  }
} finally { await browser.close(); }
