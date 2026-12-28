// node tests/car-mirrors.mjs [base-git-ref]      no game build needed
// The door mirrors of every car: the housing, its rim, its dark back and its glass face outward on both sides (2026-12-27: on
// all but the Rovente the housing faced in, so one mirror read as an empty ring and the other as a black hole), and the glass
// is dark. With a base ref, also that nothing else of any car is another: triangle by triangle the same in the same mesh
// to the last bit, any that differ within the mirrors, and every finish the same but the glass's.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { venueBrowser } from './venue-browser.mjs';

const base = process.argv[2], sha = base && execFileSync('git', ['rev-parse', '--verify', '--end-of-options', base + '^{commit}']).toString().trim();
const original = (file) => execFileSync('git', ['show', sha + ':top-speed-ultra/' + file], { maxBuffer: 16 * 1024 * 1024 });
const REACH = 0.3;      // m from the middle of a mirror: its housing, its glass and its stalk

// in the page, one car at a time from both versions (a quarter of a million triangles each)
async function inspect(REACH) {
  const records = {};
  const hex = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
  const finish = async (m) => {
    const out = { key: m.customProgramCacheKey() };
    for (const [k, v] of Object.entries(m)) {
      if (['uuid', 'version', '_listeners', 'id'].includes(k)) continue;
      if (!v?.isTexture) { out[k] = v; continue; }
      const i = v.image; out[k] = [i.width, i.height, v.wrapS, v.wrapT, v.colorSpace, v.repeat, await hex(i.data ?? i.getContext('2d').getImageData(0, 0, i.width, i.height).data)];
    }
    return hex(new TextEncoder().encode(JSON.stringify(out)));
  };
  const one = async ({ T, buildCar, bodyFor }, car, quality, edition, doorMirror) => {
    let seed = 79001; Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    const g = buildCar({ car, quality, edition, doorMirror }), M = bodyFor(car).MIRROR.at, meshes = {}, finishes = {};
    g.updateMatrixWorld(true);
    const list = []; g.traverse((o) => { if (o.isMesh) list.push(o); });
    let tris = 0; const facing = { L: { out: 0, all: 0 }, R: { out: 0, all: 0 }, glass: 0 };
    for (const [n, o] of list.entries()) {
      const at = o.geometry.attributes, ix = o.geometry.index, count = ix?.count ?? at.position.count, name = n + ' ' + (o.parent?.name || '') + '/' + o.name, fields = Object.keys(at).sort(), P = at.position;
      const rows = []; tris += count / 3; finishes[name] = [o.material.name, await finish(o.material), o.name === 'mirror'];
      for (let i = 0; i < count; i += 3) {
        const v = [0, 1, 2].map((k) => ix ? ix.getX(i + k) : i + k), p = v.map((k) => new T.Vector3().fromBufferAttribute(P, k)), c = p[0].clone().add(p[1]).add(p[2]).divideScalar(3);
        const corners = v.map((k) => fields.map((f) => { const a = at[f], r = []; for (let q = 0; q < a.itemSize; q++) r.push(a.array[k * a.itemSize + q]); return r.join(); }).join(';'));
        const side = Math.sign(c.x) || 1, away = Math.max(...p.map((q) => Math.hypot(q.x - side * M.x, q.y - M.y, q.z - M.z)));
        rows.push([p.map((q) => q.toArray().join()).sort().join('|'), corners.join('|'), away]);
        // the pod round the mirror's middle: does each face look away from it? (the rim slopes in to the glass like a dish:
        // its faces look back, at the driver)
        if (['mirrorPaint', 'trim', 'carbon'].includes(o.name) && Math.hypot(c.x - side * M.x, c.y - M.y, c.z - M.z) < 0.115 * (car === 'oc-hyper' ? 1.15 : 1) && c.y > M.y - 0.045 && c.z < M.z + 0.03) {
          const nn = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])); if (nn.lengthSq() < 1e-14) continue;
          const f = facing[side < 0 ? 'L' : 'R']; f.all++; if (nn.dot(c.clone().sub(new T.Vector3(side * M.x, M.y, M.z))) > 0 || o.name === 'trim' && c.z > M.z && nn.z > 0.4 * nn.length()) f.out++;
        }
      }
      if (o.name === 'mirror') facing.glass += count / 3;
      meshes[name] = rows;
    }
    const m = g.userData.materials.mirror.color;
    g.traverse((o) => o.geometry?.dispose());
    return { tris, draws: list.length, meshes, finishes, facing, glass: 0.2126 * m.r + 0.7152 * m.g + 0.0722 * m.b };
  };
  for (const quality of ['phone', 'high']) for (const car of window.now.CAR_IDS) for (const edition of car === 'oc-hyper' ? ['founder', 'standard'] : [undefined]) for (const doorMirror of [false, true]) {
    const a = await one(window.now, car, quality, edition, doorMirror), b = window.was ? await one(window.was, car, quality, edition, doorMirror) : null, bad = [];
    let turned = 0, moved = 0, far = 0;
    if (b) {
      if (a.tris !== b.tris || a.draws !== b.draws) bad.push(`${b.draws} draws, ${b.tris} triangles before`);
      for (const [name, rows] of Object.entries(a.meshes)) {
        const old = b.meshes[name]; if (!old || old.length !== rows.length) { bad.push(`mesh ${name} is another`); continue; }
        rows.forEach(([at, all, away], i) => { if (all === old[i][1]) return; if (at === old[i][0]) turned++; else moved++; far = Math.max(far, away, old[i][2]); });
        const [, f, glass] = a.finishes[name]; if (f !== b.finishes[name][1] && !glass) bad.push(`the finish of ${name} changed`);
      }
      if (far > REACH) bad.push(`a triangle ${far.toFixed(2)} m from the mirror's middle changed`);
    }
    records[[car, quality, edition ?? '-', doorMirror ? 'door mirror apart' : 'whole'].join('/')] = { tris: a.tris, draws: a.draws, facing: a.facing, glass: a.glass, turned, moved, far, compared: !!b, bad: bad.slice(0, 5) };
  }
  return records;
}

const browser = await venueBrowser(), bad = [];
try {
  const page = await browser.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const blank = resolve('tests/out/car-mirrors.html'); mkdirSync(resolve('tests/out'), { recursive: true }); writeFileSync(blank, '<!doctype html><title>Car mirrors</title>');
  await page.goto(pathToFileURL(blank).href);
  for (const name of sha ? ['now', 'was'] : ['now']) {
    const js = await build({ stdin: { resolveDir: process.cwd(), contents: `import * as T from 'three'; import { CAR_IDS } from './src/preview/car-shape'; import { buildCar } from './src/preview/car'; import { bodyFor } from './src/preview/car-body'; window.${name} = { T, CAR_IDS, buildCar, bodyFor };` },
      bundle: true, write: false, define: { 'import.meta.env': '{}' },
      plugins: name === 'was' ? [{ name: 'frozen-source', setup(b) { b.onLoad({ filter: /\.ts$/ }, ({ path }) => path.includes('node_modules') ? null : ({ contents: original(relative(process.cwd(), path)), loader: 'ts' })); } }] : [] });
    await page.addScriptTag({ content: js.outputFiles[0].text });
  }
  const cars = await page.evaluate(inspect, REACH); assert.deepEqual(errors, []);
  for (const [key, a] of Object.entries(cars)) {
    const share = (f) => f.all ? f.out / f.all : 0, { L, R } = a.facing;
    if (L.all < 200 || R.all < 200 || share(L) < 0.97 || share(R) < 0.97) bad.push(`${key}: the housing faces in (outward: left ${L.out} of ${L.all}, right ${R.out} of ${R.all})`);
    if (a.facing.glass !== 4) bad.push(`${key}: ${a.facing.glass} triangles of glass, not 4`);
    if (a.glass > 0.2) bad.push(`${key}: the glass is as bright as the sky (${a.glass.toFixed(2)})`);
    bad.push(...a.bad.map((b) => `${key}: ${b}`));
    console.log(`${key}: outward left ${L.out}/${L.all}, right ${R.out}/${R.all}; ${a.draws} draws, ${a.tris} triangles${a.compared ? `; ${a.turned} turned over, ${a.moved} moved, all within ${a.far.toFixed(2)} m of a mirror's middle` : ''}`);
  }
  for (const b of bad.slice(0, 40)) console.log('  FAIL', b);
  console.log(bad.length ? `FAIL car-mirrors: ${bad.length}` : `PASS car-mirrors: ${Object.keys(cars).length} cars and builds${sha ? ', nothing but the mirrors against ' + sha.slice(0, 9) : ''}`);
  process.exitCode = bad.length ? 1 : 0;
} finally { await browser.close(); }
