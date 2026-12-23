// node tests/anaheim-people.mjs
// Anaheim neon pass 4, step 1: "clothes keep their own colours; the nearest sign only edges them, at most about a third
// of the body's brightness, falling off with distance ... neon tints the side that faces it, never the whole tree"
// (owner-refs/briefs/anaheim-neon-pass4-2026-12-21.md). Eight of the street's people, and a shade tree, are drawn alone
// after dark in a small page of their own (the crowd's and the trees' real meshes and materials, the game's night lights,
// linear light read back), with a sign beside them and without. No game is loaded, so this takes seconds.
//  - the people: with a sign a metre away the light on a body grows by a third at the most (black clothes, the least
//    light of their own), by a fifth or less on the average, and by something on everybody; its colour stays its own (the
//    share of red, green and blue hardly moves); the side toward the sign takes most of it; at 6 m it is well under half
//    as much, past 14 m nothing (pass 3's figure, measured the same way, took four times its own light from a mint sign,
//    at every distance and on both sides: PROJECT_OC_PROGRESS.md, 2026-12-21, neon pass 4, step 1);
//  - the tree: the half that faces the sign takes most of the sign's light, the far half next to none;
//  - reduced motion: two moments of the clock give the same picture with motion off, and different ones with it on;
//  - by day no sign lights anybody.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const bundle = await build({
  stdin: { contents: `
    import * as THREE from 'three';
    import { Kit, KitBuilder } from './src/game/anaheim/Kit';
    import { cityLook } from './src/game/anaheim/StreetMesh';
    import { crowdBits, dressCode, signCode, wardrobe } from './src/game/anaheim/Crowd';
    import { Trees, treeSignCode } from './src/game/anaheim/Trees';
    const W = 512, H = 256, r = new THREE.WebGLRenderer({ antialias: false });
    const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const scene = new THREE.Scene(), night = { value: 1 }, look = cityLook(); look.dusk.value = 1; look.motion.value = 0;
    const sun = new THREE.DirectionalLight(new THREE.Color(0.55, 0.66, 1), 0.4); sun.position.set(0.26, 0.64, 0.72); scene.add(sun, new THREE.HemisphereLight(new THREE.Color(0.12, 0.16, 0.28), new THREE.Color(0.03, 0.03, 0.04), 0.25));
    const kit = new Kit({ night, detail: { value: true }, look }), trees = new Trees({ night, look }); scene.add(kit.group, trees.group);
    const cam = new THREE.OrthographicCamera(-4.2, 4.2, 2.1, -2.1, 0.1, 100), px = new Float32Array(W * H * 4);
    const h = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    // eight in a row a metre apart, facing the eye; a sign 'd' metres to the picture's left of each, at chest height
    const people = (d, colour) => { const b = new KitBuilder();
      for (let i = 0; i < 8; i++) { const o = wardrobe((k) => h(i + 1, k), i, 0); b.person(0, i - 3.5, 0, 0, 1, 0, dressCode(o), d ? signCode(0.4, -d, 1.5, colour) : 0, 0, crowdBits(1, false, true, true, o), 0, 100 + i * 400, 0); }
      kit.people([[0, b.pack()]], () => true, true, 0, 6); };
    const tree = (d, colour) => trees.place([Float32Array.from([0, 0, 0, 0, 7.9, 2.4, 0.37, 0, d ? treeSignCode(-d, 0.6, 5.5, colour) : 0, 0, 0, 0])], 0, 6, true);
    window.draw = (o) => {
      kit.group.visible = o.what === 'people'; trees.group.visible = o.what === 'tree'; night.value = o.day ? 0 : 1; look.dusk.value = o.day ? 0 : 1; look.motion.value = o.motion ? 1 : 0; look.clock.value = o.clock ?? 3;
      if (o.what === 'people') { people(o.d, o.colour ?? 4); Object.assign(cam, { left: -4.2, right: 4.2, top: 2.1, bottom: -2.1 }); cam.position.set(0, 1.0, 10); cam.lookAt(0, 1.0, 0); }
      else { tree(o.d, o.colour ?? 1); trees.look(0, 6); Object.assign(cam, { left: -9, right: 9, top: 4.5, bottom: -4.5 }); cam.position.set(0, 4.3, 30); cam.lookAt(0, 4.3, 0); }
      cam.updateProjectionMatrix(); r.setRenderTarget(target); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, cam);
      r.readRenderTargetPixels(target, 0, 0, W, H, px);
      // the light on each body (a column of the picture), and on its left and right halves; the tree as one body
      const out = [], n = o.what === 'people' ? 8 : 1, w = o.what === 'people' ? W / 8.4 : W;
      for (let i = 0; i < n; i++) { const x0 = o.what === 'people' ? (i + 0.2) * w : 0, s = { l: [0, 0, 0], r: [0, 0, 0], n: 0 };
        for (let y = 0; y < H; y++) for (let x = Math.round(x0); x < Math.round(x0 + w); x++) { const k = (y * W + x) * 4; if (px[k + 3] < 0.5) continue; s.n++; const q = x < x0 + w / 2 ? s.l : s.r; for (let c = 0; c < 3; c++) q[c] += px[k + c]; }
        out.push(s); }
      return out; };
    window.errors = () => r.info.programs.length;`, resolveDir: process.cwd(), loader: 'ts' },
  format: 'iife', platform: 'browser', target: 'es2020', bundle: true, write: false, define: { 'import.meta.env': '{}' }, logLevel: 'silent',
  plugins: [{ name: 'raw', setup(b) {
    b.onResolve({ filter: /\?raw$/ }, async (a) => { const p = await b.resolve(a.path.replace(/\?raw$/, ''), { resolveDir: a.resolveDir, kind: a.kind }); return { path: p.path, namespace: 'raw' }; });
    b.onLoad({ filter: /.*/, namespace: 'raw' }, () => ({ contents: 'export default "{}"', loader: 'js' }));   // (the map is not needed here)
  } }],
});
const dir = path.join('tests', 'out', 'anaheim-people'); mkdirSync(dir, { recursive: true });
writeFileSync(path.join(dir, 'page.html'), '<!doctype html><meta charset="utf-8"><title>people</title>');
const LUM = [0.2126, 0.7152, 0.0722], lum = (c) => c[0] * LUM[0] + c[1] * LUM[1] + c[2] * LUM[2], sum = (s) => s.l.map((v, k) => v + s.r[k]);
const share = (c) => { const t = c[0] + c[1] + c[2]; return c.map((v) => v / t); };
try {
  const browser = await launch(), page = await browser.newPage(), errors = [];
  page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 900)); });
  await page.goto('file://' + path.resolve(dir, 'page.html'));
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  assert.deepEqual(errors, []);
  const draw = (o) => page.evaluate((o) => window.draw(o), o);
  const bare = await draw({ what: 'people', d: 0 });
  assert.deepEqual(errors, []);
  assert(bare.every((s) => s.n > 1500 && lum(sum(s)) / s.n > 0.02), 'eight people, lit by the street itself ' + JSON.stringify(bare.map((s) => [s.n, +(lum(sum(s)) / s.n).toFixed(3)])));
  const gain = {};
  for (const [colour, name] of [[4, 'mint'], [1, 'magenta'], [0, 'cyan']]) for (const d of [1, 2.5, 6, 15.5]) {
    const lit = await draw({ what: 'people', d, colour });
    const g = lit.map((s, i) => (lum(sum(s)) - lum(sum(bare[i]))) / lum(sum(bare[i])));
    const side = lit.map((s, i) => (lum(s.l) - lum(bare[i].l)) / Math.max(1e-6, lum(s.r) - lum(bare[i].r)));
    const hue = lit.map((s, i) => { const a = share(sum(s)), b = share(sum(bare[i])); return Math.max(...a.map((v, k) => Math.abs(v - b[k]))); });
    gain[name + d] = { mean: g.reduce((a, b) => a + b, 0) / 8, most: Math.max(...g), least: Math.min(...g), side: Math.min(...side), hue: hue.reduce((a, b) => a + b, 0) / 8, hueMost: Math.max(...hue) };
  }
  console.log('light a sign adds to a body (share of its own), by colour and metres', JSON.stringify(Object.fromEntries(Object.entries(gain).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([a, b]) => [a, +b.toFixed(3)]))]))));
  for (const name of ['mint', 'magenta', 'cyan']) {
    const a = gain[name + 1], b = gain[name + 6], c = gain[name + 15.5];
    assert(a.most <= 0.34 && a.mean <= 0.2, `${name}: a sign adds ${(a.most * 100).toFixed(0)} % to a body (at most a third), ${(a.mean * 100).toFixed(0)} % on the average`);
    assert(a.least > 0.02, `${name}: an edge that shows`);
    assert(a.hue < 0.06 && a.hueMost < 0.14, `${name}: the clothes keep their own colours (a share moved by ${a.hue.toFixed(3)}, ${a.hueMost.toFixed(3)} at the most)`);
    assert(a.side > 1.8, `${name}: the side that faces the sign takes most of it (x${a.side.toFixed(1)})`);
    assert(b.mean < 0.45 * a.mean, `${name}: less with distance`); assert(Math.abs(c.most) < 0.002, `${name}: nothing past 14 m`);
  }
  // ---- the tree (a magenta sign: red and blue light on green leaves)
  const [dark] = await draw({ what: 'tree', d: 0 }), [near] = await draw({ what: 'tree', d: 4 });
  const neon = (c) => c[0] + c[2], grown = (k) => (neon(near[k]) - neon(dark[k])) / neon(dark[k]), tinted = (k) => share(near[k])[1] - share(dark[k])[1];
  console.log('a magenta sign 4 m off a tree: red and blue light grows by', +grown('l').toFixed(2), 'on the side that faces it,', +grown('r').toFixed(2), 'on the other; green share moves by', +tinted('l').toFixed(3), +tinted('r').toFixed(3), '| pixels', dark.n);
  assert(dark.n > 4000); assert(grown('l') > 0.5 && tinted('l') < -0.08, 'neon on the side that faces it');
  assert(grown('r') < 0.15 * grown('l') && Math.abs(tinted('r')) < 0.04, 'never the whole tree'); assert(share(dark.l)[1] > 0.38 && share(near.r)[1] > 0.38, 'the leaves are green of their own');
  // ---- by day, and with motion off
  const [d0, d1] = [await draw({ what: 'people', d: 0, day: true }), await draw({ what: 'people', d: 2.5, day: true })];
  assert.deepEqual(d1, d0, 'a sign lights somebody by day');
  const still = [await draw({ what: 'people', d: 0, clock: 3 }), await draw({ what: 'people', d: 0, clock: 9.4 })], moving = [await draw({ what: 'people', d: 0, clock: 3, motion: true }), await draw({ what: 'people', d: 0, clock: 9.4, motion: true })];
  assert.deepEqual(still[0], still[1], 'somebody moves with motion off'); assert.notDeepEqual(moving[0], moving[1], 'nobody moves');
  const leaves = [await draw({ what: 'tree', d: 0, clock: 3 }), await draw({ what: 'tree', d: 0, clock: 9.4 })], wind = [await draw({ what: 'tree', d: 0, clock: 3, motion: true }), await draw({ what: 'tree', d: 0, clock: 9.4, motion: true })];
  assert.deepEqual(leaves[0], leaves[1], 'a leaf moves with motion off'); assert.notDeepEqual(wind[0], wind[1], 'no wind');
  assert.deepEqual(errors, []);
  console.log('PASS anaheim-people');
} finally { await close(); }
