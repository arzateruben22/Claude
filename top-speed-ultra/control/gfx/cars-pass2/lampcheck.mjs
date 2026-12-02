// The headlamps of the player's car in a game build, for each car named: the lamp material's level by day and at night
// (PlayerCar.setHeadlights), the beams on, their colour, and how far the right beam starts from the nearest vertex of the
// car's 'lamp' meshes (the suite's Rovente check, for any car).
//   node lampcheck.mjs <dir with top-speed-ultra.html> [cars]
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const require = createRequire('/home/user/Claude/top-speed-ultra/');
const { chromium } = require('playwright');
const [dir, carsArg = 'rossini-gt,rossini-brio,rossini-corsa,rossini-scarlatta'] = process.argv.slice(2);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } }); page.setDefaultTimeout(600000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(path.join(dir, 'top-speed-ultra.html')).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000, polling: 500 });
  for (const id of carsArg.split(',')) {
    const r = await page.evaluate((id) => {
      const g = window.__game, c = g.car;
      if (c.config.car !== id) c.configure({ ...c.config, car: id });
      const ext = c.exterior, out = { car: c.config.car };
      c.setHeadlights(1, 1); out.night = c.mats.lamp.emissiveIntensity; out.beamsOn = c.beams.every((b) => b.visible);
      c.setHeadlights(0, 0); out.day = c.mats.lamp.emissiveIntensity;
      out.beamHex = c.beams[1].color.getHex().toString(16);
      out.beam = c.beams[1].position.toArray().map((v) => +v.toFixed(3));
      out.lampD = Infinity; ext.updateMatrixWorld(true);
      const bp = c.beams[1].position.clone(), toExt = ext.matrixWorld.clone().invert();
      let verts = 0;
      ext.traverse((o) => {
        if (o.name !== 'lamp' || !o.geometry) return;
        const p = o.geometry.attributes.position, v = bp.clone(), m = toExt.clone().multiply(o.matrixWorld);
        for (let i = 0; i < p.count; i++) { verts++; v.fromBufferAttribute(p, i).applyMatrix4(m); out.lampD = Math.min(out.lampD, v.distanceTo(bp)); }
      });
      out.lampD = +out.lampD.toFixed(4); out.lampVerts = verts;
      return out;
    }, id);
    console.log(JSON.stringify(r));
  }
  console.log('errors', errors.length, errors.slice(0, 3));
} finally { await browser.close(); }
