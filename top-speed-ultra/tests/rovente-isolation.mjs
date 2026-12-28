// node tests/rovente-isolation.mjs [base-git-ref]
// The assembled exteriors, including both OC Hypercar editions, before and after.
// Run without a game build. Both source trees use the same three.js and SwiftShader.
// The Rovente's front was redrawn on 2026-12-27 (src/preview/rovente-nose.ts), on a finer skin. Against a base from before
// that, its nose has to be a new one, and everything behind the windscreen's foot (BACK_Z) the same car: each part there
// identical to the last bit, with its finish; the skin and the parts cut along it (SKIN) the same surface, measured both ways
// (skinGap), as the skin's triangles are other ones. The paint's drawn borders (car-shape.ts masks) are the one thing there
// that is not compared. Against any later base the whole Rovente has to be identical, as every other car always has to be.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { venueBrowser } from './venue-browser.mjs';

const base = process.argv[2] || '1837d9e9f52bc87464d29d0ee18e5e4ae102d4ee';
const git = (...args) => execFileSync('git', args, { maxBuffer: 16 * 1024 * 1024 });
const sha = git('rev-parse', '--verify', '--end-of-options', base + '^{commit}').toString().trim();
const newNose = !git('ls-tree', '--name-only', sha, 'src/preview/rovente-nose.ts').length;
const original = file => git('show', sha + ':top-speed-ultra/' + file);

// Both tunes, prices, collision box, camera and controls shared with the other cars.
for (const file of ['game/cars.ts', 'game/vehicle/Physics.ts', 'game/CabinStep.ts', 'store/catalog.json',
  'store/cosmetics.json', 'preview/spec.ts', 'preview/car-mats.ts', 'preview/cockpit.ts',
  'preview/scarlatta-cabin.ts', 'preview/scarlatta-wheel.ts']) {
  assert(readFileSync('src/' + file).equals(original('src/' + file)), file + ' differs from ' + sha);
}

const BACK_Z = -0.3, SKIN = ['paint', 'carbon', 'rubber'];

// How far one surface stands from another behind BACK_Z, in mm: from every corner and every middle of `from`'s triangles
// to the nearest point of `to`'s. (Triangle lists: nine numbers each.)
function skinGap(from, to) {
  const C = 0.05, cell = v => Math.floor(v / C), key = (x, y, z) => x + ',' + y + ',' + z, bins = new Map();
  for (let i = 0; i < to.length; i += 9) {
    const [lo, hi] = [Math.min, Math.max].map(f => [0, 1, 2].map(c => cell(f(to[i + c], to[i + 3 + c], to[i + 6 + c]))));
    if ((hi[2] + 5) * C < BACK_Z) continue;
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const k = key(x, y, z); if (bins.has(k)) bins.get(k).push(i); else bins.set(k, [i]);
    }
  }
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], part = x => Math.min(1, Math.max(0, x || 0));
  const reach = (p, i) => {                                     // squared distance from p to triangle i
    const [e, f, v] = [[to[i + 3], to[i + 4], to[i + 5]], [to[i + 6], to[i + 7], to[i + 8]], p].map(q => q.map((n, c) => n - to[i + c]));
    const ee = dot(e, e), ef = dot(e, f), ff = dot(f, f), ve = dot(e, v), vf = dot(f, v), det = ee * ff - ef * ef;
    const at = (s, t) => { const w = v.map((n, c) => n - s * e[c] - t * f[c]); return dot(w, w); };
    if (det > 1e-18) { const s = (ff * ve - ef * vf) / det, t = (ee * vf - ef * ve) / det; if (s >= 0 && t >= 0 && s + t <= 1) return at(s, t); }
    const h = part((vf - ve + ee - ef) / (ee - 2 * ef + ff));
    return Math.min(at(part(ve / ee), 0), at(0, part(vf / ff)), at(1 - h, h));
  };
  const seen = new Set(), out = { points: 0, mean: 0, over4: 0, worst: 0 };
  const measure = p => {
    if (p[2] < BACK_Z) return;
    const id = p.map(v => v.toFixed(5)).join(); if (seen.has(id)) return; seen.add(id);
    let best = 0.15 ** 2; const c = p.map(cell);                // (nothing within three cells: 150 mm, a hole or an extra part)
    for (let ring = 1; ring <= 3 && best > ((ring - 1) * C) ** 2; ring++)
      for (let x = -ring; x <= ring; x++) for (let y = -ring; y <= ring; y++) for (let z = -ring; z <= ring; z++)
        if (ring === 1 || Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === ring)
          for (const i of bins.get(key(c[0] + x, c[1] + y, c[2] + z)) ?? []) best = Math.min(best, reach(p, i));
    const mm = Math.sqrt(best) * 1000; out.points++; out.mean += mm; if (mm > 4) out.over4++; out.worst = Math.max(out.worst, mm);
  };
  for (let i = 0; i < from.length; i += 9) {
    for (let c = 0; c < 9; c += 3) measure([from[i + c], from[i + c + 1], from[i + c + 2]]);
    measure([0, 1, 2].map(c => (from[i + c] + from[i + 3 + c] + from[i + 6 + c]) / 3));
  }
  return { points: out.points, mean: +(out.mean / out.points).toFixed(3), over4: +(out.over4 / out.points * 100).toFixed(2), worst: +out.worst.toFixed(1) };
}

// Runs inside a fresh browser page for each version. Put the Rovente first so
// accidentally editing a cached material can affect the other cars in the test.
async function inspect({ BACK_Z, SKIN, T, CAR_IDS, shapeFor, seatOffset, buildCar, restyleCar, BUDGET, buildVespera, buildHover, TRAFFIC_SPECS, buildTrafficCar }) {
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
    const meshes = [], geometry = [], nose = [], back = [], surface = [], switches = {}, box = new T.Box3();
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
        // Behind the windscreen's foot: each whole triangle there, with all that is stored at its corners.
        // (The windscreen's uv is a length along the glass from its lower edge, which is on the new front: up to 8 mm. Not compared.)
        const skin = SKIN.includes(mesh.name), glass = ['glass', 'frit'].includes(mesh.name), rear = [];
        const fields = Object.keys(attributes).sort().filter(k => !glass || k !== 'uv').map(k => attributes[k]);
        for (let i = 0, n = index?.count ?? a.count; i < n; i += 3) {
          const t = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
          if (skin) for (const v of t) surface.push(a.getX(v), a.getY(v), a.getZ(v));
          else if (t.every(v => a.getZ(v) > BACK_Z)) for (const v of t) for (const f of fields)
            for (let c = 0; c < f.itemSize; c++) rear.push(f.array[v * f.itemSize + c]);
        }
        if (rear.length) back.push([mesh.name, rear.length, await bytes(new Float32Array(rear)), await finish(mesh.material)]);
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
      nose: nose.sort(([a], [b]) => a.localeCompare(b)), back: back.sort(([a], [b]) => a.localeCompare(b)), surface, switches };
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
    for (const car of ['rossini-scarlatta', ...CAR_IDS.filter(id => id !== 'rossini-scarlatta')]) {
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

async function run(browser, before) {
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
    const result = await page.evaluate(inspect, await page.evaluateHandle(more => Object.assign(window.models, more), { BACK_Z, SKIN }));
    assert.deepEqual(errors, []);
    return result;
  } finally { await page.close(); }
}

const browser = await venueBrowser();
try {
  const before = await run(browser, true);
  const after = await run(browser, false);
  assert.deepEqual(Object.keys(after.records), Object.keys(before.records));
  for (const [key, old] of Object.entries(before.records)) {
    const next = after.records[key];
    if (next.frame) console.log(key, 'meshes/triangles', old.meshes + '/' + old.triangles, '->',
      next.meshes + '/' + next.triangles, 'main pass calls/triangles',
      old.frame.calls + '/' + old.frame.triangles, '->', next.frame.calls + '/' + next.frame.triangles);
    if (key.startsWith('rossini-scarlatta/')) {
      assert.deepEqual(next.seat, old.seat);
      assert(old.back.length > 5 && old.surface.length > 9e4 && next.nose.length, key + ' has no back or no nose to compare');
      assert.deepEqual(next.back, old.back, key + ' changed behind the windscreen');
      if (newNose) {
        assert.notDeepEqual(next.nose, old.nose, key + ' still has the old nose');
        // Measured on the first new front: 0.19 mm on average, 0.8 % of the points over 4 mm and 30.6 mm at worst, those
        // at the roof's openings, where the skin ends in triangles under the glass and its black border.
        for (const [way, gap] of [['new to old', skinGap(next.surface, old.surface)], ['old to new', skinGap(old.surface, next.surface)]]) {
          console.log('  skin behind the windscreen,', way, 'mm', JSON.stringify(gap));
          assert(gap.mean <= 0.25 && gap.over4 <= 1 && gap.worst <= 35, key + ' has another shape behind the windscreen: ' + JSON.stringify(gap));
        }
        const [[l0, , f0], [r0, h0, b0]] = old.bounds, [[l1, , f1], [r1, h1, b1]] = next.bounds;
        for (const [a, b] of [[l0, l1], [r0, r1], [h0, h1], [b0, b1]]) assert(Math.abs(a - b) < 0.001, key + ' is wider, taller or longer behind');
        console.log('  ', old.back.length, 'other parts behind it identical; a new nose, its front end at', f0.toFixed(3), '->', f1.toFixed(3), 'm');
      } else for (const part of ['nose', 'geometry', 'paints', 'bounds']) assert.deepEqual(next[part], old[part], key + ' changed: ' + part);
      console.log('  max texture edge px', old.largestTexture, '->', next.largestTexture,
        'all overlays calls/triangles', old.allLamps.calls + '/' + old.allLamps.triangles, '->',
        next.allLamps.calls + '/' + next.allLamps.triangles);
      assert(next.largestTexture <= before.budget.textureSize, key + ' texture too large');
      for (const { calls, triangles } of [next.frame, next.allLamps]) {
        assert(calls <= before.budget.calls && triangles <= before.budget.tris, key + ' exceeds the exterior budget');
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
    } else assert.deepEqual(next, old, key + ' changed');
  }
  console.log('PASS', Object.keys(after.records).length, 'model configurations against', sha);
} finally { await browser.close(); }
