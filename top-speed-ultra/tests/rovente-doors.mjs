// node tests/rovente-doors.mjs [dist/index.html] [picture directory]
// Geometry on both model tiers, then (with a game build) the real locked Garage card.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { venueBrowser } from './venue-browser.mjs';

const [file, out] = process.argv.slice(2);
const browser = await venueBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const bundle = await build({ bundle: true, write: false, stdin: { resolveDir: process.cwd(), contents: `
    import { buildCar } from './src/preview/car';
    import { addRoventeDoors, addCarDoor, doorOutline, doorClearance, bayLimit } from './src/preview/car-doors';
    import { BUDGET } from './src/preview/spec';
    Object.assign(window, { buildCar, addRoventeDoors, addCarDoor, doorOutline, doorClearance, bayLimit, BUDGET });
  ` } });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const quality of ['phone', 'high']) {
    const measured = await page.evaluate(quality => {
      const check = (ok, why) => { if (!ok) throw Error(quality + ' ' + why); };
      const car = 'rossini-scarlatta', model = buildCar({ car, quality, doorMirror: 'both' });
      // Count the triangles still standing across a doorway by their centroids
      // in the car's original local frame, independently of the clipping code.
      const { fb, rb, rt, ft } = doorOutline(car);
      const inDoor = (body, name, side) => {
        const g = body.getObjectByName(name).geometry, p = g.attributes.position, ix = g.index;
        let n = 0;
        for (let i = 0; i < ix.count; i += 3) {
          const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
          const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3;
          const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3;
          if (side * x < 0.58 || y < fb[1] + 0.005 || y > rt[1] - 0.025) continue;
          const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
          const edge = (lo, hi) => lo[0] + (hi[0] - lo[0]) * (y - lo[1]) / (hi[1] - lo[1]);
          if (z > edge(fb, ft) + 0.008 && z < edge(rb, rt) - 0.008) n++;
        }
        return n;
      };
      const trims = ['led', 'scoop', 'scoopMesh', 'paint'];
      const original = model.children.filter(m => m.isMesh).map(m => [m, m.geometry.index]);
      const cost = () => {
        let calls = 0, tris = 0;
        model.traverseVisible(o => { if (o.isMesh) { calls++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } });
        check(calls <= BUDGET.car.calls && tris <= BUDGET.car.tris, 'exterior over budget: ' + calls + '/' + tris);
        return { calls, tris };
      };
      const shut = cost(), pair = addRoventeDoors(model, quality), left = pair.driver.hinge, right = model.getObjectByName('right-butterfly');
      const L = left.getObjectByName('door-skin'), R = right.getObjectByName('door-skin');
      check(left.getObjectByName('door-mirror') && right.getObjectByName('passenger-mirror'), 'missing mirror');
      const clearance = doorClearance(car, pair.driver);
      check(!clearance.inside && !clearance.mirrorHits && !clearance.mirrorInside, 'clipping: ' + JSON.stringify(clearance));
      let peak = 0, opened;
      const p = left.position.clone(), q = p.clone();
      for (let i = 0; i <= 40; i++) {
        const amount = 1 - Math.abs(20 - i) / 20;
        pair.set(amount); model.updateMatrixWorld(true);
        check(L.visible === (amount > 0) && R.visible === L.visible, 'leaf visibility at ' + i);
        if (i === 20) {
          opened = cost();
          for (const name of trims) for (const side of [-1, 1]) check(!inDoor(model, name, side), 'garage obstruction ' + name);
          const s = pair.driver.state();
          check(s.rise > 1 && s.degrees > 66 && s.out > 0, 'door did not rise: ' + JSON.stringify(s));
          check(model.getObjectByName('glass').geometry.index.count < original.find(([o]) => o.name === 'glass')[1].count, 'fixed side glass');
        }
        L.children.forEach((o, k) => {
          if (!o.isMesh) return;
          const b = R.children[k], g = o.geometry;
          check(b.geometry === g, 'leaves do not share ' + o.name);
          for (let n = 0; n < g.index.count; n += 3) {
            p.fromBufferAttribute(g.attributes.position, g.index.getX(n));
            q.copy(p).applyMatrix4(b.matrixWorld); p.applyMatrix4(o.matrixWorld); p.x *= -1;
            check(q.distanceTo(p) < 1e-6, 'asymmetric ' + o.name + ' at ' + i);
            peak = Math.max(peak, p.x);
          }
        });
      }
      check(original.every(([m, ix]) => m.geometry.index === ix), 'closed geometry changed');
      check(cost().calls === shut.calls && cost().tris === shut.tris, 'closed leaf cost');
      const limit = bayLimit(pair.driver, x => x <= -1.24);
      check(limit < 1 && limit > 0, 'no clearance limit in a tight bay');
      pair.driver.limit = limit; pair.set(1);
      check(pair.amount === limit && left.rotation.x === right.rotation.x, 'limit not mirrored');
      pair.dispose();
      check(model.userData.doorMirror.parent === model && model.userData.passengerMirror.parent === model, 'mirrors not returned');
      check(original.every(([m, ix]) => m.geometry.index === ix), 'dispose with doors up left a cut');
      // Driver-only exit and re-entry. Keep the passenger side completely shut.
      const road = buildCar({ car, quality, doorMirror: true });
      const driver = addCarDoor(road, car, 'butterfly', quality);
      const before = trims.map(name => inDoor(road, name, -1));
      const passenger = trims.map(name => inDoor(road, name, 1));
      const ride = doorClearance(car, driver);
      check(!ride.inside && !ride.mirrorHits && !ride.mirrorInside, 'driver clipping: ' + JSON.stringify(ride));
      driver.set(1);
      trims.forEach((name, i) => {
        check(before[i] && !inDoor(road, name, -1), 'driver obstruction ' + name);
        check(inDoor(road, name, 1) === passenger[i], 'passenger door moved on exit');
        check(driver.hinge.getObjectByName(name), 'detached ' + name);
      });
      driver.set(0);
      trims.forEach((name, i) => check(inDoor(road, name, -1) === before[i], 'missing trim on return ' + name));
      driver.dispose();
      return { quality, shut, opened, peak, limit, samples: clearance.samples, exitSamples: ride.samples, cleared: before };
    }, quality);
    console.log('PASS 41 poses and tight bay', measured);
  }
  if (file) {
    page.setDefaultTimeout(240_000);
    await page.addInitScript(() => localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, graphicsCheck: 'done' })));
    console.log('Opening the Garage at 390 × 844');
    await page.goto(pathToFileURL(file).href + '#owner=0');
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.mp-carline') && !document.querySelector('.loading-screen,.loadbar'));
    await page.locator('.mp-carline').click();
    const card = page.locator('.car-track > .gcell.car[data-car="rossini-scarlatta"]');
    await card.evaluate(e => e.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }));
    const open = card.getByRole('button', { name: 'Open both butterfly doors' });
    await open.waitFor();
    assert(await card.locator('.car-lock').isVisible(), 'missing locked preview');
    const box = await open.boundingBox();
    assert(box.width >= 44 && box.height >= 44, 'small control');
    const shoot = async name => { if (out) { mkdirSync(out, { recursive: true }); await page.screenshot({ path: out + '/' + name + '.jpg', quality: 80 }); } };
    await card.locator('.car-under').evaluate(img => img.decode());
    await shoot('locked');
    console.log('PASS locked Garage control', box);
    for (const up of [true, false]) {
      await card.getByRole('button', { name: (up ? 'Open' : 'Close') + ' both butterfly doors' }).tap();
      await page.waitForFunction(up => {
        const r = window.__game.rv, m = r?.stage?.car;
        return r?.live && !r.playing && !r.dirty && ['left-butterfly', 'right-butterfly'].every(name => {
          const h = m?.getObjectByName(name);
          return h && h.getObjectByName('door-skin').visible === up && (up ? h.rotation.x < -1.16 : !h.rotation.x);
        });
      }, up);
      await shoot(up ? 'both-open' : 'both-closed');
      assert(await card.locator('.car-lock').isVisible());
      console.log('PASS locked Garage', up ? 'open' : 'closed', await page.evaluate(() => window.__game.revealState));
    }
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
