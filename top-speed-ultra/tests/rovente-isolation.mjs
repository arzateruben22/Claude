// node tests/rovente-isolation.mjs [base-git-ref]
// The assembled exteriors, including both OC Hypercar editions. Without a ref: today's Rovente against its own rules (budget,
// lamps, diffuser, lacquer), and every other car built after it against the same car built in a page where the Rovente
// never was: nothing it does to a shared material, map or shape may reach them.
// With a ref: also before and after, for a change that is meant to touch only the Rovente's back: the shared files, its
// nose and every other car must be as they were at that commit. (Until 2026-12-28 that was always done, against 1837d9e9:
// it could only fail once the other cars, the cockpits and the Rovente's front had been changed on purpose.)
// Run without a game build. Both source trees use the same three.js and SwiftShader.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { venueBrowser } from './venue-browser.mjs';

const base = process.argv[2];
const git = (...args) => execFileSync('git', args, { maxBuffer: 16 * 1024 * 1024 });
const sha = base && git('rev-parse', '--verify', '--end-of-options', base + '^{commit}').toString().trim();
const original = file => git('show', sha + ':top-speed-ultra/' + file);

// Both tunes, prices, collision box, camera and controls shared with the other cars.
if (sha) for (const file of ['game/cars.ts', 'game/vehicle/Physics.ts', 'game/CabinStep.ts', 'store/catalog.json',
  'store/cosmetics.json', 'preview/spec.ts', 'preview/car-mats.ts', 'preview/cockpit.ts',
  'preview/scarlatta-cabin.ts', 'preview/scarlatta-wheel.ts']) {
  assert(readFileSync('src/' + file).equals(original('src/' + file)), file + ' differs from ' + sha);
}

// Runs inside a fresh browser page for each version. Put the Rovente first so
// accidentally editing a cached material can affect the other cars in the test.
async function inspect([{ T, CAR_IDS, shapeFor, seatOffset, buildCar, restyleCar, BUDGET, buildVespera, buildHover, TRAFFIC_SPECS, buildTrafficCar }, rovente]) {
  const bytes = async data => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), b => b.toString(16).padStart(2, '0')).join('');
  const hash = o => bytes(new TextEncoder().encode(JSON.stringify(o)));
  const pictures = new WeakMap();
  let largestTexture;
  async function texture(t) {
    const img = t.image;
    largestTexture = Math.max(largestTexture, img.width, img.height);
    if (!pictures.has(img)) {
      const { width, height } = img;
      const data = img.data ?? img.getContext('2d').getImageData(0, 0, width, height).data;
      pictures.set(img, await bytes(data));
    }
    return [img.width, img.height, pictures.get(img), t.wrapS, t.wrapT, t.colorSpace, t.offset, t.repeat,
      t.center, t.rotation, t.flipY, t.minFilter, t.magFilter, t.anisotropy];
  }
  async function finish(m) {
    const out = { cacheKey: m.customProgramCacheKey() };
    for (const [key, v] of Object.entries(m)) {
      if (['uuid', 'version', '_listeners'].includes(key)) continue;
      out[key] = v?.isTexture ? await texture(v) : v;
    }
    return hash(out);
  }

  async function signature(group, car, quality) {
    group.updateMatrixWorld(true);
    const meshes = [], geometry = [], nose = [], switches = {}, box = new T.Box3();
    let triangles = 0;
    group.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const mesh of meshes) {
      const { attributes, index, drawRange, groups } = mesh.geometry;
      const a = attributes.position;
      triangles += (index?.count ?? a.count) / 3;
      if (mesh.name !== 'contact-shadow') {
        mesh.geometry.computeBoundingBox();
        box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
      }
      const buffers = {};
      for (const [name, field] of Object.entries({ ...attributes, index })) if (field) {
        const data = field.array;
        if (!data.every(Number.isFinite)) throw Error(car + ' invalid ' + mesh.name + '/' + name);
        buffers[name] = [data.constructor.name, field.itemSize, field.normalized, await bytes(data)];
      }
      geometry.push([mesh.name, mesh.matrixWorld.elements, mesh.visible, mesh.castShadow, mesh.receiveShadow,
        mesh.renderOrder, mesh.layers.mask, drawRange, groups, buffers]);
      if (car !== 'rossini-scarlatta') continue;
      // Front of the axle, including splitter, lamp housings, badge and nose.
      // Ignore the contact shadow quad, whose size includes the hips.
      if (mesh.name !== 'contact-shadow') {
        const front = [];
        for (let i = 0; i < a.count; i++) if (a.getZ(i) < -1.65) {
          front.push(a.getX(i), a.getY(i), a.getZ(i));
        }
        if (front.length) nose.push([mesh.name, front.length / 3, await bytes(new Float32Array(front))]);
      }
      if (['tail', 'sigL', 'sigR', 'reverse', 'brakeGlow'].includes(mesh.name)) {
        const rear = [];
        for (let i = 0; i < a.count; i++) if (a.getZ(i) > 2) rear.push(a.getX(i));
        switches[mesh.name] = { visible: mesh.visible, left: rear.filter(x => x < 0).length,
          right: rear.filter(x => x > 0).length, levels: mesh.material.userData.levels };
      }
    }
    largestTexture = 0;
    const paints = {};
    const palette = car ? { factory: shapeFor(car).paint, red: 0x9c0c1a, white: 0xf3f1ec, black: 0x0c0d11, blue: 0x1d4f9c } : { factory: null };
    for (const [name, paint] of Object.entries(palette)) {
      if (name !== 'factory') restyleCar(group, quality, car, { paint });
      paints[name] = await hash(await Promise.all(meshes.map(mesh => finish(mesh.material))));
    }
    return { geometry: await hash(geometry), largestTexture, triangles, meshes: meshes.length, bounds: [box.min.toArray(), box.max.toArray()], paints,
      nose: nose.sort(([a], [b]) => a.localeCompare(b)), switches };
  }

  const renderer = new T.WebGLRenderer();
  renderer.setSize(320, 180);
  renderer.shadowMap.enabled = true;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 16 / 9, 0.1, 20);
  const sun = new T.DirectionalLight(0xffffff, 3);
  sun.position.set(3, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(256, 256);
  const sky = new T.HemisphereLight(0xe1edff, 0x635641, 1.5);
  scene.add(sun, sky);
  const gl = renderer.getContext(), rgba = new Uint8Array(320 * 180 * 4);
  // Count real links too, including programs created and released in one frame.
  const link = gl.linkProgram.bind(gl);
  let links = 0;
  gl.linkProgram = p => { links++; link(p); };
  async function render(group) {
    scene.add(group);
    camera.position.set(3.4, 1.6, 5.9);
    camera.lookAt(0, 0.62, 0);
    // Three resets renderer.info after its shadow pass, as specified by the game's exterior budget.
    renderer.render(scene, camera);
    const { calls, triangles } = renderer.info.render;
    gl.readPixels(0, 0, 320, 180, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    if (gl.isContextLost() || !rgba.some((v, i) => i % 4 !== 3 && v > 32)) throw Error('No image');
    scene.remove(group);
    return { calls, triangles, pixels: await bytes(rgba) };
  }
  const records = {};
  function dispose(group) { group.traverse(o => o.geometry?.dispose()); }
  for (const quality of ['phone', 'high']) {
    for (const car of [...rovente ? ['rossini-scarlatta'] : [], ...CAR_IDS.filter(id => id !== 'rossini-scarlatta')]) {
      for (const edition of car === 'oc-hyper' ? ['founder', 'standard'] : ['factory']) {
        // The headlamp texture scatters 400 flecks via Math.random. Reset
        // per car, since creating one more geometry also takes a random UUID.
        let seed = 79001;
        Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
        const group = buildCar({ car, quality, edition: edition === 'factory' ? undefined : edition });
        const key = [car, quality, edition].join('/');
        const frame = await render(group);
        // signature() cycles through the swatches and leaves the car blue.
        const factory = group.userData.materials;
        const panel = factory.rearPaint && group.children.find(m => m.material === factory.rearPaint);
        const nose = group.getObjectByName('paint');
        if (factory.rearPaint && (panel?.name !== 'paint' || nose?.material !== factory.paint))
          throw Error(key + ' missing rear paint or displaced the nose');
        records[key] = { ...await signature(group, car, quality), frame, seat: seatOffset(shapeFor(car)) };
        if (car === 'rossini-scarlatta') {
          // Stress the optional lamp overlays together. Do not alter shared materials.
          group.traverse(mesh => { if (['sigL', 'sigR', 'reverse', 'brakeGlow'].includes(mesh.name)) mesh.visible = true; });
          const spill = group.getObjectByName('ember');
          if (spill) {
            // Warm only the existing lamps. A full scene.compile would include the
            // hidden spill, masking a new shader on its first night draw.
            if (spill.visible) throw Error(key + ' diffuser already on in daylight');
            sun.intensity = 0.3;
            sky.intensity = 0.2;
            const off = await render(group);
            const programs = renderer.info.programs.length, warmLinks = links;
            const lamp = renderer.properties.get(group.getObjectByName('brakeGlow').material).currentProgram;
            spill.visible = true;
            const on = await render(group);
            records[key].night = {
              programs, programsOn: renderer.info.programs.length, links: links - warmLinks,
              shared: !!lamp && lamp === renderer.properties.get(spill.material).currentProgram,
              draws: on.calls - off.calls, changed: on.pixels !== off.pixels,
            };
            sun.intensity = 3;
            sky.intensity = 1.5;
          }
          records[key].allLamps = await render(group);
          if (factory.rearPaint) {
            if (panel.material === factory.rearPaint || nose.material === factory.paint ||
                !panel.material.color.equals(nose.material.color))
              throw Error(key + ' rear panel missed paint swap');
            restyleCar(group, quality, car, { paint: shapeFor(car).paint });
            if (panel.material !== factory.rearPaint || nose.material !== factory.paint)
              throw Error(key + ' stock lacquer did not return');
          }
        }
        dispose(group);
      }
    }
    for (const kind of Object.keys(TRAFFIC_SPECS)) {
      const group = buildTrafficCar(kind, 0x9c0c1a, quality);
      records['traffic/' + quality + '/' + kind] = await signature(group);
      dispose(group);
    }
    const v = buildVespera(quality === 'high');
    records['oc_vespera/' + quality] = await signature(v.group);
    dispose(v.group);
  }
  for (const id of ['oc_halo', 'oc_monarch']) {
    const { group, ground } = buildHover(id);
    group.add(ground);
    records[id] = await signature(group);
    dispose(group);
  }
  renderer.dispose();
  return { records, budget: BUDGET.car };
}

async function run(browser, { before = false, rovente = true } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    const blank = resolve('tests/out/rovente-isolation.html');
    mkdirSync(resolve('tests/out'), { recursive: true });
    writeFileSync(blank, '<!doctype html><title>Car isolation</title>');
    await page.goto(pathToFileURL(blank).href);
    const bundle = await build({
      stdin: { resolveDir: process.cwd(), contents: `
        import * as T from 'three';
        import { CAR_IDS, shapeFor, seatOffset } from './src/preview/car-shape';
        import { buildCar, restyleCar } from './src/preview/car';
        import { BUDGET } from './src/preview/spec';
        import { TRAFFIC_SPECS, buildTrafficCar } from './src/preview/traffic';
        import { buildVespera } from './src/ultra/vespera';
        import { buildHover } from './src/ultra/hoverStudy';
        window.models = { T, CAR_IDS, shapeFor, seatOffset, buildCar, restyleCar, BUDGET, buildVespera, buildHover, TRAFFIC_SPECS, buildTrafficCar };
      ` },
      bundle: true, write: false, define: { 'import.meta.env': '{}' },
      plugins: before ? [{ name: 'frozen-source', setup(b) {
        b.onLoad({ filter: /\.ts$/ }, ({ path }) => ({ contents: original(relative(process.cwd(), path)), loader: 'ts' }));
      } }] : [],
    });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(inspect, await page.evaluateHandle(q => [window.models, q], rovente));
    assert.deepEqual(errors, []);
    return result;
  } finally { await page.close(); }
}

const browser = await venueBrowser();
try {
  const after = await run(browser), alone = await run(browser, { rovente: false });
  const others = Object.keys(after.records).filter(key => !key.startsWith('rossini-scarlatta/'));
  assert.deepEqual(others, Object.keys(alone.records));
  for (const key of others) assert.deepEqual(after.records[key], alone.records[key], key + ' is another car once the Rovente was built');
  for (const quality of ['phone', 'high']) {
    const key = `rossini-scarlatta/${quality}/factory`, next = after.records[key];
    console.log(key, 'meshes/triangles', next.meshes + '/' + next.triangles, 'main pass calls/triangles', next.frame.calls + '/' + next.frame.triangles,
      'all overlays', next.allLamps.calls + '/' + next.allLamps.triangles, 'max texture edge px', next.largestTexture);
    assert(next.largestTexture <= after.budget.textureSize, key + ' texture too large');
    for (const { calls, triangles } of [next.frame, next.allLamps]) {
      assert(calls <= after.budget.calls && triangles <= after.budget.tris, key + ' exceeds the exterior budget');
    }
    const { sigL, sigR, tail, reverse, brakeGlow } = next.switches;
    assert(!sigL.visible && !sigR.visible && !reverse.visible && !brakeGlow.visible);
    assert(sigL.left && !sigL.right && sigR.right && !sigR.left);
    assert(reverse.left && reverse.right && brakeGlow.left && brakeGlow.right);
    assert(tail.visible && tail.left > 50 && tail.right > 50 && tail.levels[1] >= 2.5 * tail.levels[0]);
    const night = next.night;
    assert(night?.changed && night.draws === 1, key + ' diffuser spill did not draw');
    console.log(key, 'diffuser off/on programs', night.programs, '->', night.programsOn, 'new links', night.links);
    assert.equal(night.links, 0, key + ' linked a shader when the diffuser lit');
    assert.equal(night.programsOn, night.programs, key + ' changed the program count');
    assert(night.shared, key + ' did not reuse the brake glow program');
  }
  if (sha) {
    const before = await run(browser, { before: true });
    assert.deepEqual(Object.keys(after.records), Object.keys(before.records));
    for (const [key, old] of Object.entries(before.records)) {
      const next = after.records[key];
      if (!key.startsWith('rossini-scarlatta/')) { assert.deepEqual(next, old, key + ' changed'); continue; }
      assert.deepEqual(next.seat, old.seat);
      assert.deepEqual(next.nose, old.nose);
    }
  }
  console.log('PASS', Object.keys(after.records).length, 'model configurations', sha ? 'against ' + sha : '');
} finally { await browser.close(); }
