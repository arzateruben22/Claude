// CPU only, no on-foot build required. Exercise both venues with untextured stand-ins for materials.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * as T from 'three';
    export { Kit } from './src/onfoot/lot57/geom';
    export { buildVenue } from './src/onfoot/lot57/venue';
    export { buildTrees } from './src/onfoot/lot57/trees';
    export { buildLot } from './src/onfoot/lot57/lot';
    export { buildStreets } from './src/onfoot/lot57/data';
    export * from './src/onfoot/engine/venue-batches';
    export { buildStreets as barStreets } from './src/onfoot/engine/streets';
    export { loadSite } from './src/onfoot/venues/sportsbar/def';
    export { buildBarVenue } from './src/onfoot/venues/sportsbar/venue';
    export { applyLod, finishLod } from './src/onfoot/venues/sportsbar/lod';
    export { batchRetroRoom, ROOM_TAPS } from './src/onfoot/venues/sportsbar/retro-room';
    export { BarToon } from './src/onfoot/venues/sportsbar/look';
    export { LotFolk } from './src/onfoot/venues/sportsbar/lotfolk';
    export { cullFarStreets } from './src/onfoot/venues/sportsbar/street-culling';
  ` }, write: false, bundle: true, format: 'esm', platform: 'node', loader: { '.glb': 'dataurl', '.webp': 'dataurl' },
  define: { 'import.meta.env': '{}' },   // (the store's build settings, read since the Round 8 cloud wallet)
});
const { T, Kit, buildVenue, buildTrees, buildLot, buildStreets, packVenueBatch, trimVenueBatch, venueInstances, barStreets, loadSite, cullFarStreets, LotFolk, BarToon, buildBarVenue, applyLod, finishLod, batchRetroRoom, ROOM_TAPS } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('baked attributes and triangle order survive packing, including seams and repeated positions', () => {
  const kit = new Kit(), mat = new T.MeshBasicMaterial(), mats = new Proxy({}, { get: () => mat });
  buildStreets(kit, mats);
  const hall = buildVenue(kit, mats), lot = buildLot(kit, mats);
  buildTrees(kit, mats, [...hall.trees, ...lot.trees]);
  let before = 0, after = 0, corners = 0;
  for (const mesh of kit.finish(new T.Group())) {
    const g = mesh.geometry, src = Object.entries(g.attributes), n = g.attributes.position.count;
    before += 38 * n;
    corners += n;
    packVenueBatch(g, true);
    assert.equal(g.index?.count ?? g.attributes.position.count, n);
    let bytes = g.index?.array.byteLength ?? 0;
    for (const [key, a] of src) {
      const out = g.attributes[key].array;
      bytes += out.byteLength;
      for (let i = 0; i < n; i++) {
        const j = g.index ? g.index.getX(i) : i;
        for (let k = 0; k < a.itemSize; k++) {
          const value = a.array[i * a.itemSize + k];
          assert.equal(out[j * a.itemSize + k], out instanceof Uint16Array ? T.DataUtils.toHalfFloat(value) : value);
        }
      }
    }
    assert(bytes <= n * 38);
    after += bytes;
  }
  assert(after < before * 0.8);
  console.log({ corners, before, after });
});

test('opaque instances follow the moving eye with colours intact, shadows and mirrors keep the whole lot', () => {
  const scene = new T.Scene(), group = new T.Group();
  const eye = new T.PerspectiveCamera(78, 375 / 812, 0.05, 100), mirror = eye.clone();
  const m = new T.InstancedMesh(new T.BoxGeometry(2, 1.8, 4.7), new T.MeshBasicMaterial(), 33);
  scene.add(group); group.add(m); group.rotation.y = 0.27;
  const count = venueInstances(scene, eye, visit => visit(group));
  const all = new Map(), matrix = new T.Matrix4(), color = new T.Color();
  for (let i = 0; i < m.count; i++) {
    const x = (i - 16) * 2.75;
    m.setMatrixAt(i, matrix.makeTranslation(x, 0.9, -12));
    m.setColorAt(i, color.setRGB(i / 64, 0, 0));
    all.set(x, i / 64);
  }
  scene.updateMatrixWorld();
  for (const x of [-40, -5, 0, 13, 45, 95, 0]) {
    eye.position.x = x; eye.updateMatrixWorld();
    const view = new T.Frustum().setFromProjectionMatrix(eye.projectionMatrix.clone().multiply(eye.matrixWorldInverse));
    scene.onBeforeRender(null, scene, eye);
    const expected = new Set();
    for (const x of all.keys()) {
      const box = new T.Box3().setFromBufferAttribute(m.geometry.attributes.position).translate(new T.Vector3(x, 0.9, -12)).applyMatrix4(group.matrixWorld);
      if (view.intersectsBox(box)) expected.add(x);
    }
    m.onBeforeRender(null, scene, eye);
    assert.equal(m.count, count(m));
    assert(m.count < all.size);
    const drawn = new Set();
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, matrix); drawn.add(matrix.elements[12]); }
    for (const x of expected) assert(drawn.has(x));
    m.onAfterRender(null, scene, eye);
    m.onBeforeRender(null, scene, mirror);
    assert.equal(m.count, all.size);
    const lot = new Map();
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, matrix); m.getColorAt(i, color); lot.set(matrix.elements[12], color.r); }
    assert.deepEqual(lot, all);
    m.onAfterRender(null, scene, mirror);
  }
  m.count = 0;
  scene.onBeforeRender(null, scene, eye);
  m.onBeforeRender(null, scene, eye);
  assert.equal(m.count, 0);
  m.onAfterRender(null, scene, eye);
  assert.equal(m.count, 0);
});

test('the two camera passes cull independently and leave the Low range intact', () => {
  const g = new T.BufferGeometry(), pts = [];
  for (const x of [-40, -20, 0, 20, 40]) for (let k = 0; k < 32; k++) pts.push(x, 0, -5, x + 1, 0, -5, x, 1, -5);
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setDrawRange(3, 4 * 96 - 6);
  const m = new T.Mesh(g), eye = new T.PerspectiveCamera(60, 1, 0.05, 100), sun = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 100);
  trimVenueBatch(m);
  sun.position.x = -40; sun.updateMatrixWorld();
  m.onBeforeShadow(null, m, eye, sun);
  assert.deepEqual(g.drawRange, { start: 3, count: 93 });
  m.onAfterShadow();
  m.onBeforeRender(null, null, eye);
  assert.deepEqual(g.drawRange, { start: 192, count: 96 });
  m.onAfterRender();
  assert.deepEqual(g.drawRange, { start: 3, count: 4 * 96 - 6 });
});

test('joined building batches keep only their original Low shadow casters', () => {
  const g = new T.BufferGeometry(), pts = [];
  // Deliberately cut through one 32-triangle block.
  for (let i = 0; i < 75; i++) pts.push(0, 0, -5, 1, 0, -5, 0, 1, -5);
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const m = new T.Mesh(g), sun = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 100);
  let low = true;
  trimVenueBatch(m, () => low ? 99 : Infinity);
  for (const size of [99, 225, 99]) {
    m.onBeforeShadow(null, m, sun, sun);
    assert.deepEqual(g.drawRange, { start: 0, count: size });
    m.onAfterShadow();
    assert.equal(g.drawRange.count, Infinity);
    m.onBeforeRender(null, null, sun);
    assert.deepEqual(g.drawRange, { start: 0, count: 225 });
    m.onAfterRender();
    low = !low;
  }
});

test('bar streets keep every potentially visible triangle through turns and the full set for shadows and probes', async () => {
  const { frame, slice, def } = await loadSite();
  const material = new T.MeshBasicMaterial(), mats = new Proxy({}, { get: () => material });
  const { far } = barStreets(slice, mats, { frame, centre: [18, 8], nearR: 210, dropSegs: def.site.dropSegs ?? [], keepHost: def.site.keepHost.bld, far: 'simple', colliderR: 140 });
  const eye = new T.PerspectiveCamera(62, 844 / 390, 0.05, 2600), probe = eye.clone();
  const mesh = far.group.getObjectByName('far-simple'), g = mesh.geometry;
  const bytes = () => Object.values(g.attributes).reduce((sum, a) => sum + a.array.byteLength, g.index?.array.byteLength ?? 0);
  const before = bytes(), count = g.attributes.position.count;
  cullFarStreets(far.group, eye);
  assert.ok(bytes() < before);
  const index = g.index.array, pos = g.attributes.position;
  assert.equal(index.length, count);
  const triangles = () => {
    const ids = [];
    for (let i = 0; i < count; i += 3) ids.push(index[i] * count * count + index[i + 1] * count + index[i + 2]);
    return ids.sort((a, b) => a - b);
  };
  const all = triangles(), view = new T.Frustum(), box = new T.Box3(), point = new T.Vector3();
  for (const down of [false, true]) for (const yaw of [0, 2, 4, 0]) {
    eye.position.set(0, down ? 29 : 1.7, 0);
    eye.lookAt(Math.sin(yaw), eye.position.y - (down ? 1.43 : 0), Math.cos(yaw));
    eye.updateMatrixWorld();
    view.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
    mesh.onBeforeRender(null, null, eye);
    assert.ok(g.drawRange.count < count * (down ? 0.4 : 1));
    for (let i = g.drawRange.count; i < count; i += 3) {
      box.makeEmpty();
      for (let k = i; k < i + 3; k++) box.expandByPoint(point.fromBufferAttribute(pos, index[k]));
      assert.equal(view.intersectsBox(box), false);
    }
    mesh.onAfterRender(null, null, eye);
    mesh.onBeforeRender(null, null, probe);
    assert.equal(g.drawRange.count, Infinity);
    assert.deepEqual(triangles(), all);
  }
});

test('each parking lot body releases its bone texture once on a preset change or venue exit', async () => {
  const { def } = await loadSite();
  const grid = { inRegion: () => true, isFree: () => true, height: () => 0, path: () => null };
  const people = new LotFolk(grid, def.parking.stalls, [], [0, 0]);
  const releases = new Map();
  for (const [q, count] of [['low', 5], ['hd', 10], ['ultra', 16], ['hd', 10], ['low', 5]]) {
    people.setQuality(q);
    for (const times of releases.values()) assert.equal(times, 1);
    for (let j = 0; j < count; j++) people.update(0, 0, 0);
    assert.equal(people.ready, true);
    const skeletons = new Set();
    people.group.traverse(m => { if (m.isSkinnedMesh) skeletons.add(m.skeleton); });
    assert.equal(skeletons.size, count);
    for (const skeleton of skeletons) {
      skeleton.computeBoneTexture();
      const texture = skeleton.boneTexture;
      releases.set(texture, 0);
      texture.addEventListener('dispose', () => releases.set(texture, releases.get(texture) + 1));
    }
  }
  people.dispose();
  assert.equal(releases.size, 46);
  for (const times of releases.values()) assert.equal(times, 1);
});

test('a reused Retro TV samples only the current broadcast after switching down', () => {
  const toon = new BarToon({}), image = new T.Texture();
  const screen = new T.MeshStandardMaterial({ map: image, emissiveMap: image });
  const mesh = new T.Mesh(new T.PlaneGeometry(), screen);
  mesh.name = 'bar-screens-tv';
  toon.style(mesh);
  const cached = mesh.material;
  assert.notEqual(cached, screen);
  for (let i = 0; i < 2; i++) {
    toon.unstyle();
    assert.equal(mesh.material, screen);
    screen.map.dispose();
    screen.map = screen.emissiveMap = new T.Texture();
    toon.style(mesh);
    toon.sync();
    assert.equal(mesh.material, cached);
    assert.equal(cached.map, screen.map);
    assert.equal(cached.emissiveMap, screen.emissiveMap);
  }
  toon.dispose();
  screen.map.dispose();
  screen.dispose();
  mesh.geometry.dispose();
});

test('Retro bar preserves every visible corner and baked light through cutaway, taps and a preset switch', async () => {
  const site = await loadSite(), world = new T.Group(), kit = new Kit();
  const solid = new T.MeshBasicMaterial(), lamp = new T.MeshBasicMaterial();
  const mats = new Proxy({}, { get: (_, name) => name === 'lamp' ? lamp : solid });
  const venue = buildBarVenue(kit, mats, site.frame, site.def.rooms[0], site.restRing, site.unitOuter);
  const ranges = finishLod(kit), meshes = kit.finish(world, kit.emitters, true);
  for (const m of meshes) packVenueBatch(m.geometry, false);
  applyLod(meshes, ranges, true);
  for (const m of venue.meshes) world.add(m);
  const originals = world.children.slice();
  const room = batchRetroRoom(world);
  const batched = originals.filter(m => m.layers.isEnabled(ROOM_TAPS));
  assert.ok(batched.length >= 12 && batched.every(m => !m.layers.isEnabled(0)));
  for (const cut of [false, true, false]) {
    for (const m of originals) {
      if (m.name === 'unit-ceiling' || m.name === 'wall-front') m.visible = !cut;
      if (m.name.startsWith('cut-')) m.visible = cut && m.name === 'cut-front';
    }
    room.update();
    for (const name of ['retro-room', 'retro-lamps']) {
      const joined = world.getObjectByName(name), g = joined.geometry;
      let next = 0;
      for (const m of batched) {
        if (!m.visible || m.material !== joined.material) continue;
        const { attributes, index, drawRange } = m.geometry;
        const end = Math.min(index?.count ?? attributes.position.count, drawRange.start + drawRange.count);
        for (let i = drawRange.start; i < end; i++) {
          const a = index ? index.getX(i) : i, b = g.index.getX(next++);
          for (const key of ['position', 'normal', 'color', 'glow']) {
            for (const axis of ['getX', 'getY', 'getZ']) assert.equal(g.attributes[key][axis](b), attributes[key][axis](a));
          }
        }
      }
      assert.ok(next > 0);
      assert.equal(g.drawRange.count, next);
    }
  }
  room.dispose();
  assert.equal(world.children.length, originals.length);
  assert.ok(originals.every(m => m.layers.mask === 1));
});
