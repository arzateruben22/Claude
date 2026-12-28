// The Schefller, inside (phase 2): the lobby, the lift, two stairs, floors 2 to 5 and the cat.
//   node tests/schefller.mjs --only=plan            Node only: walks every storey, the baked light, the sizes (seconds)
//                                                   (and the roof: the lift within 9 s, both stairs, the glass doors with
//                                                   and without the Rooftop Key, the water, back to the car)
//   node tests/schefller.mjs --only=lift            the lift's buttons at nine phone sizes, notch and home bar included:
//                                                   all on the screen, 44 px or more, nothing over them, clear of the others
//   node tests/schefller.mjs --only=rooms           the walking page: every place's budget and what comes back on
//                                                   leaving [--quality=low|hd|ultra --size=390x844 --clock=Sun:12.5 --shots]
//   node tests/schefller.mjs --only=walk            the walking page, live: street, lobby, lift to 3, stairs to 4, back
//                                                   to the car, every browser tick watched [--quality= --size=]
//   node tests/schefller.mjs --only=deck            the roof's places alone, as `rooms`
//   node tests/schefller.mjs --only=roof            the walking page, live: with the key street, lobby, lift to the roof,
//                                                   the pool, a drink at the bar, a seat, the Car button back to the
//                                                   street; without it the lift says why and the glass door stays shut
//   node tests/schefller.mjs --only=drive           the same from the driver's seat and back to it (the game's build)
// ONFOOT_HTML / GAME_HTML name the builds (default dist/onfoot/index.html, dist/top-speed-ultra.html); frames go to
// SCHEFLLER_OUT (default tests/out/schefller/). The frame rules are tests/anaheim-park.mjs's: no blackout, fade, held
// frame or overlay, and neither the page's own work in a tick nor the gap between two ticks over 250 ms.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const only = arg('only', 'plan,lift,rooms,walk,roof,drive').split(','), quality = arg('quality', 'low'), [W, H] = arg('size', '390x844').split('x').map(Number), [day, hour] = arg('clock', 'Sun:12.5').split(':');
const PAGE = pathToFileURL(path.resolve(process.env.ONFOOT_HTML ?? path.join(ROOT, 'dist/onfoot/index.html'))).href, GAME = pathToFileURL(path.resolve(process.env.GAME_HTML ?? path.join(ROOT, 'dist/top-speed-ultra.html'))).href;
const OUT = path.resolve(process.env.SCHEFLLER_OUT ?? path.join(ROOT, 'tests/out/schefller')); mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = async (name, fn) => { const t = Date.now(); try { console.log(`PASS  ${name}  ${(await fn()) ?? ''}  (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { failed++; console.log(`FAIL  ${name}  ${e.message}`); } };
const GX = -5100, GZ = -8350;                                            // the walking page's local metres to the game's

// ------------------------------------------------------------------------------------------------------- plan
if (only.includes('plan')) {
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => undefined), set: () => true });
  globalThis.HTMLCanvasElement ??= class { width = 1; height = 1; getContext() { return ctx; } };
  globalThis.document ??= { createElement: () => new globalThis.HTMLCanvasElement() };
  const entry = `export { House, openStreet } from './src/onfoot/schefller/walk'; export { Player } from './src/onfoot/lot57/player'; export { ColliderSet, poly } from './src/onfoot/lot57/collide';
    export { WalkGrid } from './src/onfoot/lot57/walkgrid'; export { schefllerRing } from './src/onfoot/schefller/plan'; export { hall, neighbours, BENCH, DOORS } from './src/onfoot/schefller/floor';
    export { lobbyRooms, LOBBY_SEATS } from './src/onfoot/schefller/lobby'; export { cab, stairModule } from './src/onfoot/schefller/core'; export * as lv from './src/onfoot/schefller/levels'; export { SPOTS } from './src/onfoot/schefller/cat';
    export { makeRoof } from './src/onfoot/schefller/roof'; export * as deck from './src/onfoot/schefller/roof/plan'; export { stairHead } from './src/onfoot/schefller/roof/head'; export * as THREE from 'three';`;
  const b = await build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', loader: { '.webp': 'dataurl', '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl' }, define: { 'import.meta.env': '{}' } });
  const M = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].contents).toString('base64')), still = { x: 0, y: 0, run: false };
  const street = () => {
    const set = new M.ColliderSet(); set.add(M.poly(M.schefllerRing(), 'building', true)); const grid = new M.WalkGrid(-392, -104, 304, 192); grid.rect(grid.region, -60, -88, 30, -85); grid.rect(grid.raised, -60, -88, 30, -85);
    const door = M.openStreet(set, grid); set.rebuild(); grid.computeFree(set); const p = new M.Player(set, grid, () => false), h = new M.House(p); p.place(-35, -86.5);
    const s = { p, h, bar(on) { h.barred = door.on = on; set.rebuild(); grid.computeFree(set, true); }, t: 0, dy: 0, log: [], open() { h.ready = true; door.on = false; set.rebuild(); grid.computeFree(set, true); }, step(k = still) { const y = p.y; p.step(k); h.step(Math.hypot(k.x, k.y) > 0.15); s.t += 1 / 60; s.dy = Math.max(s.dy, Math.abs(p.y - y)); }, until(f, max = 60) { const a = s.t; while (!f() && s.t - a < max) s.step(); assert(f(), `still waiting after ${max} s on ${h.id} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}, ${p.y.toFixed(1)}`); return s.t - a; } };
    h.onLevel = (to) => s.log.push(to); return s;
  };
  await check('plan: the front doors stay shut until there is a room behind them', () => { const s = street(); assert.equal(s.p.goTo(-20, -92.6)?.at(-1)?.[1] < -91.5, false); s.open(); assert(s.p.goTo(-20, -92.6)); s.until(() => s.h.id === 'L'); });
  await check('plan: street, lobby, lift to 3, stairs to 5 and down to the lobby, never moved, never a jump', () => {
    const s = street(), { p, h } = s; s.open(); p.goTo(-20, -92.6); s.until(() => h.id === 'L'); assert(p.goTo(-4.6, -99.1)); s.until(() => !p.path); s.until(() => h.lift.open === 1); assert(p.goTo(-4.6, -96.7)); s.until(() => !p.path);
    assert(h.press('3')); const ride = s.until(() => h.id === '3' && h.lift.open === 1); assert(Math.abs(p.y - 8) < 1e-6, `on ${p.y}`); assert(p.goTo(-0.4, -98.9)); s.until(() => !p.path); let climb = 0;
    for (const [d, id] of [[1, '4'], [1, '5'], [-1, '4'], [-1, '3'], [-1, '2'], [-1, 'L'], [1, '2']]) { assert(h.climb(d), `no way ${d > 0 ? 'up' : 'down'} from ${h.id}`); climb = s.until(() => !p.path); assert.equal(h.id, id); }
    assert(p.goTo(-2, -132.4), 'no way up the long hall'); s.until(() => !p.path); assert(h.climb(1)); s.until(() => !p.path); assert.equal(h.id, '3'); assert(s.dy < 0.075, `a step of ${s.dy.toFixed(3)} m in one tick`); assert.equal(p.rescues, 0);
    return `ride ${ride.toFixed(1)} s, a flight ${climb.toFixed(1)} s, most in one tick ${(s.dy * 100).toFixed(1)} cm, ${s.log.join(' ')}`;
  });
  await check('plan: the top of both stairs is closed until there is a roof, and the lift has no R', () => { const s = street(); s.open(); s.h.put('5', -0.4, -98.9); assert.equal(s.h.climb(1), null); assert.equal(s.h.press('R'), false); assert.equal(s.h.levels.has('R'), false); });
  // ---- the roof: the real Level, its key a switch in our hand, and nothing drawn
  const withRoof = (key = true, built = true) => {
    const s = street(), k = { key, built }, mats = new Proxy({}, { get: (t, n) => (t[n] ??= new M.THREE.MeshStandardMaterial()) });
    const R = M.makeRoof({ scene: new M.THREE.Scene(), mats, quality: () => 'low', sun: new M.THREE.DirectionalLight(), hemi: null, clock: () => ({ day: 6, hour: 13 }), key: () => (k.key ? null : 'You need the Rooftop Key') });
    R.level.ready = () => k.built; s.open(); s.h.addLevel(R.level); s.shut = []; s.h.onShut = (w) => s.shut.push(w); return Object.assign(s, { k, R });
  };
  const walk = (s, x, z) => { assert(s.p.goTo(x, z), `no way to ${x}, ${z} from ${s.p.x.toFixed(1)}, ${s.p.z.toFixed(1)} on ${s.h.id}`); s.until(() => !s.p.path); assert(Math.hypot(s.p.x - x, s.p.z - z) < 0.6, `stopped at ${s.p.x.toFixed(1)}, ${s.p.z.toFixed(1)} on the way to ${x}, ${z}: ${s.p.lastGaveUp?.by}`); };
  await check('roof: with the key, lobby to roof by lift within 9 s, out on the deck, never moved, never a jump', () => {
    const s = withRoof(), { p, h } = s; h.put('L', -4.6, -99.1); s.until(() => h.lift.open === 1); walk(s, -4.6, -96.7); s.dy = 0; assert(h.press('R')); const ride = s.until(() => h.id === 'R' && h.lift.open === 1, 12); assert(h.trip.open && Math.abs(h.trip.s - ride) < 0.05, `its own count ${h.trip.s}`); assert(ride <= 9, `${ride.toFixed(1)} s`); assert(Math.abs(p.y - 17.6) < 1e-6, `on ${p.y}`);
    walk(s, -4.6, -101); assert.equal(p.room.head, Infinity); assert(s.dy < 0.075, `a step of ${s.dy.toFixed(3)} m`); assert.equal(p.rescues, 0); return `${ride.toFixed(1)} s from the button to open doors`;
  });
  await check('roof: down the pool steps, along the pool, out by the shelf, up to the Overlook: every height where it should be', () => {
    const s = withRoof(), { p, h } = s; h.put('R', -4.6, -99.1); s.dy = 0; for (const [x, z, y] of [[-21, -115, 0], [-16, -112, -1.2], [-16, -128, -0.25], [-21, -128, 0], [-1.6, -118, -0.9], [-4, -113.5, 0], [-25, -98.2, 0], [-30, -112, 4.8], [-4.6, -99.1, 0]]) { walk(s, x, z); assert(Math.abs(p.y - 17.6 - y) < 0.12, `${x}, ${z}: ${(p.y - 17.6).toFixed(2)}, not ${y}`); }
    assert(s.dy < 0.075, `a step of ${s.dy.toFixed(3)} m in one tick`); assert.equal(p.rescues, 0); return `most in one tick ${(s.dy * 100).toFixed(1)} cm`;
  });
  await check('roof: with the key, up both stairs from five, out through the glass, and down again', () => {
    const s = withRoof(), { p, h } = s; for (const [x, z, out] of [[-0.4, -98.7, -98], [-2, -132.7, -133.4]]) { h.put('5', x, z); s.dy = 0; assert(h.climb(1)); s.until(() => !p.path); assert.equal(h.id, 'R'); assert(Math.abs(p.y - 17.6) < 0.02 && (p.z - out) * (out === -98 ? -1 : 1) > 0.4, `at ${p.x}, ${p.z}, ${p.y}`); walk(s, -4, -108); walk(s, x, z); assert(h.climb(-1)); s.until(() => !p.path); assert.equal(h.id, '5'); assert(s.dy < 0.075); } assert.equal(p.rescues, 0); assert.deepEqual(s.shut, []);
  });
  await check('roof: without the key the lift stays and says why, both stairs end at a shut glass door, and you can always go back', () => {
    const s = withRoof(false), { p, h } = s; h.put('5', -4.6, -99.1); s.until(() => h.lift.open === 1); walk(s, -4.6, -96.7); assert.equal(h.press('R'), false); assert.equal(h.why, 'You need the Rooftop Key'); assert.equal(h.lift.to, null);
    for (const [x, z, sign] of [[-0.4, -98.7, 1], [-2, -132.7, -1]]) { h.put('5', x, z); s.shut.length = 0; assert(h.climb(1)); s.until(() => !p.path); assert.equal(h.id, 'R'); assert(h.locked && h.doorA === 0 && h.doorB === 0); assert.equal(s.shut.length, 1, 'it did not say why');
      const inside = () => (p.z - (sign > 0 ? -98 : -133.4)) * sign; p.yaw = sign > 0 ? Math.PI : 0; for (let i = 0; i < 240; i++) s.step({ x: Math.sin(i / 9) * 0.4, y: 1, run: true }); assert(inside() > 0.3, `through the glass: ${p.x}, ${p.z}`); assert.equal(h.climb(1), null); assert(h.climb(-1)); s.until(() => !p.path); assert.equal(h.id, '5'); }
    h.put('5', -0.4, -98.7); h.climb(1); s.until(() => !p.path); let car = false; h.onCar = () => { car = true; }; assert(h.toCar()); s.until(() => car, 120); assert.equal(h.id, 'street'); assert.equal(p.rescues, 0);
  });
  await check('roof: the key bought at the glass door opens it within two seconds; gone while you are out there, you can still leave', () => {
    const s = withRoof(false), { p, h } = s; h.put('5', -0.4, -98.7); h.climb(1); s.until(() => !p.path); s.k.key = true; const t = s.until(() => h.doorA === 1, 3); assert(t <= 2); walk(s, -4, -110); s.k.key = false; for (let i = 0; i < 120; i++) s.step(); let car = false; h.onCar = () => { car = true; }; h.toCar(); s.until(() => car, 120); return `${t.toFixed(1)} s`;
  });
  await check('roof: a lift that gets there before the deck is built keeps its doors shut until it is', () => { const s = withRoof(true, false), { h, p } = s; h.put('5', -4.6, -96.7); s.p.x = -4.6; h.press('R'); for (let i = 0; i < 60 * 5; i++) s.step(); assert.equal(h.lift.open, 0); assert(Math.abs(p.y - 17.6) < 1e-6 && h.lift.speed === 0); s.k.built = true; s.until(() => h.lift.open === 1, 2); });
  await check('roof: back to the car by itself from the pool, the Overlook and every kind of seat', () => {
    const s = withRoof(), { p, h } = s, kinds = new Map(s.R.seats.map((q) => [q.at, q])); let most = 0;
    for (const at of [[-16, -112], [-30, -115], ...kinds.values()]) { h.lift.at = 'R'; const seat = Array.isArray(at) ? null : at; h.put('R', seat ? seat.ax : at[0], seat ? seat.az : at[1]); if (seat) { p.sit(seat, true); s.step(); } let car = false; h.onCar = () => { car = true; }; assert(h.toCar()); most = Math.max(most, s.until(() => car, 120)); assert.equal(h.id, 'street'); } return `${kinds.size} kinds of seat, ${most.toFixed(0)} s at most to the pavement`;
  });
  await check('roof: 4,000 random walks with the key and 2,000 without never leave the floors or get into a wall', () => {
    let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, seen = {};
    for (const [key, n] of [[true, 4000], [false, 2000]]) { const s = withRoof(key), { p, h } = s; h.put(key ? 'R' : '5', -0.4, -98.7);
      for (let k = 0; k < n; k++) { p.yaw = R() * 6.283; if (R() < 0.05 && h.stairHere) h.climb(R() < 0.5 ? 1 : -1); const st = p.path ? still : { x: 0, y: 1, run: R() < 0.4 }; for (let i = 0; i < (p.path ? 700 : 20 + R() * 50); i++) s.step(st); seen[h.id] = (seen[h.id] ?? 0) + 1; if (h.inLift && R() < 0.6) h.press(['L', '2', '3', '4', '5', 'R'][Math.floor(R() * 6)]);
        if (h.id !== 'street') { assert(p.clearance(p.x, p.z) > 0.26, `in a wall on ${h.id} at ${p.x}, ${p.z}`); assert(Math.abs(h.floorAt(p.x, p.z) - p.y) < 0.5, `off the floor on ${h.id} at ${p.x}, ${p.z}: ${p.y} not ${h.floorAt(p.x, p.z)}`); } if (!key) assert(h.id !== 'R' || h.stairHere, `out on the roof without a key at ${p.x}, ${p.z}`); if (k % 400 === 399) h.put(['R', '5', 'L'][k % 3 === 0 && !key ? 1 : key ? Math.floor(R() * 2) : 1], -0.4, -98.7); }
      assert.equal(p.rescues, 0); } return JSON.stringify(seen);
  });
  await check('plan: while a round of Cops & Robbers is on the doors stay shut, and open again after it', () => {
    const s = street(), { p, h } = s; s.open(); s.bar(true); p.place(-20, -88); p.yaw = Math.PI; for (let i = 0; i < 180; i++) s.step({ x: 0, y: 1, run: true }); assert.equal(h.id, 'street'); assert(h.front === 0 && p.z > -91.2, `the doors opened: ${p.z}`); s.bar(false); for (let i = 0; i < 60; i++) s.step(); assert.equal(h.front, 1);
  });
  await check('plan: from any door of any hallway you can walk to every door, seat and window', () => {
    const s = street(); s.open(); let n = 0; for (const id of ['2', '5']) { s.h.put(id); for (const d of M.DOORS) { const k = d.face === 'n' ? [d.x, d.z - 0.8] : [d.x + (d.face === 'e' ? 0.8 : -0.8), d.z], q = s.h.cur.grid.path(s.p.x, s.p.z, ...k), e = q?.at(-1); assert(e && Math.hypot(e[0] - k[0], e[1] - k[1]) < 0.6, `door ${d.n} on ${id}`); n++; } }
    for (const [id, seats] of [['L', M.LOBBY_SEATS], ['3', M.BENCH]]) { s.h.put(id); for (const q of seats) { const e = s.h.cur.grid.path(s.p.x, s.p.z, q.ax, q.az)?.at(-1); assert(e && Math.hypot(e[0] - q.ax, e[1] - q.az) < 0.5, `seat ${q.id}`); n++; } } return `${n} places`;
  });
  await check('plan: the cat can be reached and petted at all fourteen spots', () => { const s = street(); s.open(); for (const c of M.SPOTS) { s.h.put(c.level); let ok = false; for (let a = 0; a < 6.28 && !ok; a += 0.3) { const x = c.x + Math.sin(a) * 1.1, z = c.z + Math.cos(a) * 1.1, e = s.h.cur.grid.path(s.p.x, s.p.z, x, z)?.at(-1); ok = !!e && Math.hypot(e[0] - c.x, e[1] - c.z) < 1.4; } assert(ok, `${c.where}: nowhere to stand`); } return `${M.SPOTS.length} spots`; });
  await check('plan: 4,000 random walks never leave the building\'s floors or get into a wall', () => {
    const s = street(), { p, h } = s; s.open(); h.put('4'); let seed = 1; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, seen = {};
    for (let k = 0; k < 4000; k++) { p.yaw = R() * 6.283; const st = { x: 0, y: 1, run: R() < 0.4 }; for (let i = 0; i < 20 + R() * 50; i++) s.step(st); seen[h.id] = (seen[h.id] ?? 0) + 1; if (h.inLift && R() < 0.6) h.press(['L', '2', '3', '4', '5'][Math.floor(R() * 5)]);
      if (h.id !== 'street') { assert(p.clearance(p.x, p.z) > 0.26, `in a wall on ${h.id} at ${p.x}, ${p.z}`); assert(Math.abs(h.floorAt(p.x, p.z) - p.y) < 0.35, `off the floor on ${h.id} at ${p.x}, ${p.z}`); } if (k % 400 === 399) h.put(['2', 'L', '5', '3'][k % 4]); }
    assert.equal(p.rescues, 0); return JSON.stringify(seen);
  });
  await check('plan: back to the car from the fifth floor by itself', () => { const s = street(); s.open(); s.h.put('5', 10, -99); let car = false; s.h.onCar = () => { car = true; }; assert(s.h.toCar()); const t = s.until(() => car, 120); assert.equal(s.h.id, 'street'); return `${t.toFixed(0)} s to the pavement`; });
  await check('plan: the rooms are small, and no corner is black or burnt out', () => {
    const [shell, things] = M.lobbyRooms(), rooms = { lobby: shell, 'lobby things': things, hall: M.hall(), stair: M.stairModule(M.lv.STAIR_A, 3.2, true), cab: M.cab(), 'stair head A': M.stairHead(M.lv.STAIR_A, true), 'stair head B': M.stairHead(M.lv.STAIR_B, false) }; for (const n of [2, 3, 4, 5]) rooms['door steps ' + n] = M.neighbours(n, rooms.hall); const out = [], t0 = performance.now();
    for (const [n, r] of Object.entries(rooms)) { const t = r.triangles, it = r.bake(1e9); while (!it.next().done); const g = r.geometry(), a = g.attributes.aLit, e = g.attributes.aCol; let dark = 0, hot = 0; for (let i = 0; i < a.count; i++) { if (e.getW(i) > 0.5) continue; const v = a.getX(i) ** 2 * 3 + a.getY(i) ** 2 * 3; if (v < 0.1) dark++; if (v > 2.99) hot++; } assert(dark / a.count < 0.05 && hot === 0, `${n}: ${dark} dark, ${hot} burnt of ${a.count}`); let bytes = g.index.array.byteLength; for (const v of Object.values(g.attributes)) bytes += v.array.byteLength; assert(t < 7000 && bytes < 700e3, `${n}: ${t} triangles, ${bytes} bytes`); out.push(`${n} ${t}`); g.dispose(); }
    return `${out.join(', ')} triangles, light baked in ${Math.round(performance.now() - t0)} ms`;
  });
}

if (only.join() === 'plan') { console.log(failed ? `${failed} FAILED` : 'ALL PASS'); process.exit(failed ? 1 : 0); }
const { venueBrowser } = only.some((g) => g !== 'plan') ? await import('./venue-browser.mjs') : {};
const benign = /GPU stall due to ReadPixels|CONTEXT_LOST/;
async function open(url, init = [], mobile = false) {
  const browser = await venueBrowser(), page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, ...(mobile ? { isMobile: true, hasTouch: true } : {}) })).newPage(), errors = [];
  page.setDefaultTimeout(900000); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !benign.test(m.text())) errors.push(m.text().slice(0, 400)); });
  for (const [f, a] of init) await page.addInitScript(f, a); await page.goto(url); return { browser, page, errors };
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}-${quality === 'low' ? 'retro' : quality}-${W}x${H}.jpg`), type: 'jpeg', quality: 86 });

// ------------------------------------------------------------------------------------------------------- lift
if (only.includes('lift')) {
  const { setInsets } = await import('./safe-areas.mjs'), { browser, page, errors } = await open(`${PAGE}?hint=0&quality=${quality}`, [], true);
  try {
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 300 }); await page.evaluate(() => window.__onfoot.schefllerTest.put('3', -4.6, -99.1)); await page.waitForFunction(() => window.__onfoot.schefller().lift.open === 1);
    await page.evaluate(([x, z]) => window.__onfoot.tap(x, z), [-4.6 + GX, -96.7 + GZ]); await page.waitForSelector('#liftPanel.on');
    const side = { top: 0, right: 59, bottom: 21, left: 59 }, up = { top: 59, right: 0, bottom: 34, left: 0 }, bare = { top: 0, right: 0, bottom: 0, left: 0 };
    for (const [w, h, inset] of [[667, 375, bare], [667, 331, bare], [568, 320, bare], [844, 390, side], [932, 430, side], [375, 667, bare], [375, 553, bare], [320, 568, bare], [393, 852, up]]) await check(`lift ${w} x ${h}${inset === bare ? '' : ', notch and home bar'}: every floor's button in reach`, async () => {
      await setInsets(page, inset); await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(900);
      const r = await page.evaluate((i) => { const bad = [], all = [...document.querySelectorAll('#liftPanel button')], q = document.getElementById('liftPanel').getBoundingClientRect(); let least = 99;
        for (const e of all) { const b = e.getBoundingClientRect(), hit = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); least = Math.min(least, b.width, b.height); if (b.left < i.left || b.top < i.top || b.right > innerWidth - i.right || b.bottom > innerHeight - i.bottom) bad.push(`${e.dataset.level} is off the screen (${[b.left, b.top, b.right, b.bottom].map(Math.round)})`); if (hit !== e) bad.push(`${e.dataset.level} is under ${hit?.id || hit?.tagName}`); }
        for (const e of document.querySelectorAll('#hud button, #housePlace')) { if (e.closest('#liftPanel')) continue; const b = e.getBoundingClientRect(), c = getComputedStyle(e); if (b.width && c.visibility !== 'hidden' && +c.opacity > 0.05 && b.left < q.right && b.right > q.left && b.top < q.bottom && b.bottom > q.top) bad.push(`the panel lies over ${e.id}`); }
        return { bad, n: all.length, least }; }, inset);
      if (w === 667 || h === 568) await shot(page, `lift-${w}x${h}`); assert(r.n === 6 && r.least >= 44 && !r.bad.length, JSON.stringify(r)); return `${r.n} buttons of ${r.least} px`;
    });
    await check('lift: no errors on the page', () => assert.deepEqual(errors, []));
  } finally { await browser.close(); }
}

// ------------------------------------------------------------------------------------------------------- rooms
/** your save, with the Rooftop Key in it (or without) */
const haveKey = (has = true) => { localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ owned: has === false ? [] : ['rooftop_key'], equipped: {} })); };
if (only.includes('rooms') || only.includes('deck')) {
  // name: storey, x, z, yaw, pitch, view, the cat's spot, 'ride' to be moving
  const VIEWS = {
    door: ['street', -20, -88.6, 180, 2], enter: ['L', -20, -92.6, 180, 0], lounge: ['L', -26.5, -96, -120, -8], east: ['L', -19, -99.3, 95, -4], out: ['L', -14, -101, 0, 2], concierge: ['L', -20, -98.9, 180, -8, 'first', 0], lift: ['L', -4.6, -96.4, 180, 0, 'first', null, 'ride'],
    red: ['2', -4.6, -98.4, 160, 0], yellow: ['3', -2, -101, 180, -2], blue: ['4', -9, -99, -90, -3], teal: ['5', 4, -99, 90, -2, 'first', 12], window: ['5', 13, -99, 75, 0], stairs: ['3', -0.4, -97.2, -20, 8], landing: ['3', -1.6, -93.9, 0, -6], landingL: ['L', -1.6, -93.9, 0, -4], stairB: ['3', -2, -134.2, 190, 6], third: ['3', -8, -99, 80, -6, 'third'], cat: ['3', -5.6, -98.6, 215, -30, 'first', 7],
  }, DECK = {
    liftdoor: ['R', -4.6, -96.9, 180, -2], stepout: ['R', -4.6, -99.6, 180, -4], pool: ['R', -24, -108, 170, -10], ballpark: ['R', 3.6, -119, 149, -2], wading: ['R', -16.5, -112, 200, 0], bar: ['R', -18.6, -134.6, 125, -6], overlook: ['R', -26.5, -100.2, 143, -18], corehead: ['R', -2, -106, 0, 0], stairA: ['R', -0.5, -97.1, 180, -2], headA: ['R', -0.4, -97.3, 0, -8], stairAout: ['R', -0.6, -100.6, 0, -2], stairBout: ['R', -2, -131.2, 180, -2], tops: ['5', -1.6, -94.2, 180, 22], roofthird: ['R', -20, -116, 150, -8, 'third'], thirdpool: ['R', -16.5, -118, 20, -4, 'third'],
  };
  // Ultra has no budget of its own in the game (its street is drawn whole: 398 calls and 2,047,257 triangles from the pavement
  // on 2026-12-22), so each place is held to a stated ceiling here: no place inside or on the roof may cost more than that street
  const ULTRA = { street: [460, 2100000], lobby: [460, 2100000], lift: [180, 300000], stairs: [460, 2100000], floor: [240, 450000], roof: [460, 2100000] };
  // the GPU memory the building may add while you are in it, MB (HD and Ultra share the 1,024-dot atlas and the finer deck)
  const MORE = { low: 12, hd: 24, ultra: 25 }[quality];
  const { gpuMemInit } = await import('./gpu-mem.mjs'), { browser, page, errors } = await open(`${PAGE}?hint=0&quality=${quality}`, [[gpuMemInit], [haveKey]]);
  try {
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 300 }); assert.equal(await page.evaluate(() => window.__onfootError ?? null), null);
    await page.evaluate(([d, h]) => { const f = window.__onfoot; f.freeze(true); f.setClock(d, h); }, [day, +hour]);
    const seen = [];
    for (const [name, v] of Object.entries(only.includes('deck') ? DECK : { ...VIEWS, ...DECK })) await check(`rooms ${quality} ${W}x${H}: ${name} is inside its budget`, async () => {
      const r = await page.evaluate(([l, x, z, yaw, pitch, view, cat, pre]) => {
        const f = window.__onfoot, T = f.schefllerTest; if (l === 'street') { T.put('L'); f.go(x - 5100, z - 8350); } else T.put(l, x, z); if (cat != null) T.cat(cat); f.view(view ?? 'first'); f.look(yaw, pitch); f.stepFrames(90, 1 / 30, null, 99);
        if (pre === 'ride') { f.schefllerPress('5'); f.stepFrames(62, 1 / 30, null, 99); } f.look(yaw, pitch); f.stepFrames(1, 1 / 30, null, 99); const d = f.render(); return { ...d, ...f.schefller() };
      }, v);
      if (process.argv.includes('--shots')) await shot(page, name); seen.push(r); const b = r.budget ?? { low: [150, 250000], hd: [350, 700000], ultra: ULTRA[r.state] }[quality];
      assert(r.calls <= b[0] && r.triangles <= b[1], `${r.state}: ${r.calls} calls, ${r.triangles} triangles; it may take ${b.join(' and ')}`); return `${r.state}: ${r.calls}/${b[0]} calls, ${r.triangles}/${b[1]} triangles${r.blind ? ', street not drawn' : ''}`;
    });
    await check(`rooms ${quality}: at most ${MORE} MB more on the GPU, all of it back when you walk away`, async () => {
      // At four in the morning, with nobody about: Diamond Boulevard's guests bring their own bodies as they come, building
      // or no building. The street is all looked at first, so what it uploads on first sight is not counted here either.
      // Two visits, so anything kept from each one shows.
      const away = () => page.evaluate(() => { const f = window.__onfoot; f.view('first'); f.go(-5100, -8360); f.look(180, 2); f.stepFrames(14, 1 / 30, null, 99); const s = window.__gpuMem.snap(10), k = f.stats(); return { mb: s.total, of: [s.tex, s.rb, s.buf, s.fb, s.nTex, s.nBuf], geo: k.geometries, tex: k.textures, built: f.schefller().built }; });
      await page.evaluate(() => { const f = window.__onfoot; f.setClock('Sun', 4); f.view('third'); f.stepFrames(4, 1 / 30, null, 99); f.view('first'); for (const [x, z] of [[-5172, -8436], [-5085, -8395], [-5100, -8360]]) { f.go(x, z); for (let a = 0; a < 360; a += 45) { f.look(a, 0); f.stepFrames(3, 1 / 30, null, 99); } } });
      const look = async () => { for (const v of Object.values(only.includes('deck') ? DECK : { ...VIEWS, ...DECK })) await page.evaluate(([l, x, z, yaw, pitch, view, cat]) => { const f = window.__onfoot, T = f.schefllerTest; if (l === 'street') { T.put('L'); f.go(x - 5100, z - 8350); } else T.put(l, x, z); if (cat != null) T.cat(cat); f.view(view ?? 'first'); f.look(yaw, pitch); f.stepFrames(6, 1 / 30, null, 99); }, v); return page.evaluate(() => window.__gpuMem.snap().total); };
      await look(); const before = await away(), most = await look(), after = await away(), again = (await look(), await away()), more = most - before.mb, left = after.mb - before.mb, second = again.mb - after.mb;
      assert.equal(before.built || after.built || again.built, false, 'it stood on after you left'); assert(more <= MORE, `${more.toFixed(1)} MB more`);
      for (const k of [left, second]) assert(k < 1.5 + (quality === 'low' ? 0 : 4), `${k.toFixed(1)} MB not given back: ${JSON.stringify([before, after, again])}`);
      return `${more.toFixed(1)} of ${MORE} MB more inside; left after a visit ${left.toFixed(1)} MB, after the next ${second.toFixed(1)}; geometries ${before.geo}, ${after.geo}, ${again.geo}; textures ${before.tex}, ${after.tex}, ${again.tex}`;
    });
    await check(`rooms ${quality}: no errors on the page`, () => assert.deepEqual(errors, []));
  } finally { await browser.close(); }
}

// --------------------------------------------------------------------------------------------------- the journeys
/** watches every browser tick: what drew, how long the page's own callbacks took, anything over the picture */
function watchTicks() {
  const raf = requestAnimationFrame.bind(window), J = window.__ticks = { on: false, list: [], low: [], where: '' }, c = document.createElement('canvas'); c.width = 32; c.height = 64; let g2 = null;
  const visible = (n) => { if (!n.getClientRects().length) return false; for (; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity <= 0) return false; } return true; };
  window.requestAnimationFrame = (cb) => raf((t) => {
    const a = window.__game?.frames, b = window.__onfoot?.frames, s = performance.now(); cb(t); const script = performance.now() - s; if (!J.on) return;
    let k = J.list.at(-1); if (k?.t !== t) { k = { t, script: 0, drew: false, bad: '', where: J.where }; J.list.push(k); } k.script += script; if (a !== window.__game?.frames || b !== window.__onfoot?.frames) k.drew = true;
    if (k.drew && !k.looked) { k.looked = true; for (const n of document.querySelectorAll('[data-veil],[data-arrival],#loading,.loading-screen,.loadbar,[data-vv-title]')) if (visible(n)) k.bad = n.id || n.className || 'veil'; const view = document.getElementById('view'), live = view && view.getBoundingClientRect().width && getComputedStyle(view).visibility !== 'hidden' ? view : window.__game?.renderer.domElement; if (live) { for (let n = live; n; n = n.parentElement) if (+getComputedStyle(n).opacity < 1) k.bad = 'opacity';
      if (J.list.length % 6 === 0) { g2 ??= c.getContext('2d', { willReadFrequently: true }); g2.drawImage(live, 0, 0, 32, 64); const p = g2.getImageData(0, 0, 32, 64).data; let m = 0, q = 0; for (let i = 0; i < p.length; i += 4) { const v = (p[i] + 2 * p[i + 1] + p[i + 2]) / 4; m += v; q += v * v; } const n = p.length / 4; k.contrast = Math.sqrt(Math.max(0, q / n - (m / n) ** 2)); k.mean = m / n; } } }
  });
}
/** walk in from where you stand on foot, lift to 3, stairs to 4, a look at the cat, and the Car button back */
async function journey(page, foot) {
  const st = () => page.evaluate(() => ({ ...window.__onfoot.schefller(), p: window.__onfoot.pos(), acts: window.__onfoot.actions() })), say = (w) => page.evaluate((s) => { window.__ticks.where = s; }, w), log = [];
  const go = async (what, x, z, until, a) => { await say(what); assert(await page.evaluate(([gx, gz]) => window.__onfoot.tap(gx, gz), [x + GX, z + GZ]), `no way: ${what}`); await page.waitForFunction(until, a, { timeout: 420000, polling: 100 }); };
  const stopped = () => !window.__onfoot.pos().moving, act = async (label) => { await page.locator(`${foot}#act.on, ${foot}#act2.on`).filter({ hasText: new RegExp(`^${label}$`) }).click(); };
  await go('to the pavement', -20, -86.4, () => !window.__onfoot.pos().moving && window.__onfoot.schefller().built);
  await go('in through the doors', -20, -96, () => !window.__onfoot.pos().moving && window.__onfoot.schefller().id === 'L'); await shot(page, 'walk-1-lobby'); log.push((await st()).id);
  await go('to the lift', -4.6, -99.1, stopped); await say('the doors open'); await page.waitForFunction(() => window.__onfoot.schefller().lift.open === 1); await go('into the cab', -4.6, -96.7, stopped);
  await say('the ride'); await page.locator(`${foot}#liftPanel button[data-level="3"]`).click(); await page.waitForFunction(() => window.__onfoot.schefller().lift.mode === 'moving'); const free = await page.evaluate(async () => { const o = window.__onfoot, a = o.pos().yaw; o.look(120, 0); await new Promise((r) => setTimeout(r, 300)); const b = o.pos(); return { turned: Math.abs(b.yaw - a) > 0.1, y: b.y }; }); assert(free.turned, 'you cannot look round in the lift');
  await page.waitForFunction(() => { const s = window.__onfoot.schefller(); return s.id === '3' && s.lift.open === 1; }); const at3 = await st(); assert(Math.abs(at3.p.y - 8) < 0.02, `floor 3 is at ${at3.p.y}`); log.push(at3.id);
  await go('to the stairs', -0.4, -98.9, stopped); await shot(page, 'walk-2-floor3'); await say('up the stairs'); await act('Up'); await page.waitForFunction(() => window.__onfoot.schefller().id === '4' && !window.__onfoot.pos().moving); log.push('4');
  await go('the west hall', -9, -99, stopped); await shot(page, 'walk-3-floor4'); assert(Math.abs((await st()).p.y - 11.2) < 0.02);
  await say('back to the car'); await page.locator(`${foot}#car`).click(); await page.waitForFunction(() => window.__onfoot.schefller().id === 'street'); log.push('street'); await shot(page, 'walk-4-street'); await page.waitForFunction(() => window.__onfoot.actions().includes('Drive') || (!window.__onfoot.pos().moving && window.__onfoot.schefller().errand === null), null, { timeout: 420000 });
  return log.join(' ');
}
async function rules(page, tag) {
  const T = await page.evaluate(() => { window.__ticks.on = false; return window.__ticks.list; }), cut = await page.evaluate(() => window.__ticks.cut ?? -1), top = (f) => [...T].map((k, i) => ({ v: f(k, i), w: k.where })).sort((a, b) => b.v - a.v).slice(0, 3).map((k) => `${k.v.toFixed(0)} ms (${k.w})`).join(', '), gap = (k, i) => (i && i !== cut ? k.t - T[i - 1].t : 0);
  await check(`${tag}: every browser tick drew a new picture, nothing over it`, () => { const held = T.filter((k) => !k.drew), bad = T.filter((k) => k.bad); assert(T.length > 200, `${T.length} ticks`); assert.equal(held.length, 0, `${held.length} held: ${held.slice(0, 4).map((k) => k.where)}`); assert.equal(bad.length, 0, `${bad.length} covered: ${bad.slice(0, 4).map((k) => k.bad + ' ' + k.where)}`); return `${T.length} ticks`; });
  await check(`${tag}: no blackout or blank picture`, () => { const c = T.filter((k) => k.contrast !== undefined), b = c.filter((k) => k.contrast < 8 || k.mean < 12); assert.equal(b.length, 0, b.slice(0, 5).map((k) => `${k.where}: mean ${k.mean.toFixed(0)}, contrast ${k.contrast.toFixed(1)}`).join('; ')); return `${c.length} pictures read, least contrast ${Math.min(...c.map((k) => k.contrast)).toFixed(1)}`; });
  await check(`${tag}: the page's own work in a tick stays within 250 ms`, () => { assert(Math.max(...T.map((k) => k.script)) <= 250, top((k) => k.script)); return top((k) => k.script); });
  await check(`${tag}: no gap between two ticks over 250 ms`, () => { assert(Math.max(...T.map(gap)) <= 250, top(gap)); return top(gap); });
}
if (only.includes('walk')) {
  const { browser, page, errors } = await open(`${PAGE}?hint=0&quality=${quality}`, [[watchTicks]]);
  try {
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 300 }); await page.evaluate(([d, h]) => { window.__onfoot.setClock(d, h); window.__onfoot.go(-5150, -8436); }, [day, +hour]); await page.waitForTimeout(3000);
    await page.evaluate(() => { window.__ticks.on = true; }); await check(`walk ${quality}: street, lobby, lift to 3, stairs to 4, back to the street`, () => journey(page, '')); await rules(page, `walk ${quality}`);
    await check(`walk ${quality}: built in small steps while you walked up`, async () => { const s = await page.evaluate(() => window.__onfoot.schefller()); assert(s.slices > 5 && s.longest <= 60, JSON.stringify([s.slices, s.longest])); return `${s.buildMs} ms in ${s.slices} slices, the longest step ${s.longest} ms`; });
    await check(`walk ${quality}: no errors on the page`, () => assert.deepEqual(errors, []));
  } finally { await browser.close(); }
}
/** with the key: up by the lift, out, into the water, a drink, a seat, and home */
async function roofJourney(page) {
  const O = (f, a) => page.evaluate(f, a), S = () => O(() => window.__onfoot.schefller()), say = (w) => O((s) => { window.__ticks.where = s; }, w), rest = () => page.waitForFunction(() => !window.__onfoot.pos().moving, null, { timeout: 420000, polling: 100 });
  const go = async (what, x, z) => { await say(what); assert(await O(([a, b]) => window.__onfoot.tap(a, b), [x + GX, z + GZ]), `no way: ${what}`); await rest(); const p = await O(() => window.__onfoot.pos()); assert(Math.hypot(p.x - GX - x, p.z - GZ - z) < 0.7, `${what}: stopped at ${(p.x - GX).toFixed(1)}, ${(p.z - GZ).toFixed(1)}`); };
  const press = async (label) => { await page.locator('#act.on, #act2.on').filter({ hasText: new RegExp(`^${label}$`) }).click(); };
  await go('to the pavement', -20, -86.4); await page.waitForFunction(() => window.__onfoot.schefller().built); await go('in through the doors', -20, -92.6); await go('to the lift', -4.6, -99.1);
  await say('the doors open'); await page.waitForFunction(() => window.__onfoot.schefller().lift.open === 1); await go('into the cab', -4.6, -96.7);
  await say('the ride to the roof'); assert.equal(await page.locator('#liftPanel button[data-level="R"]').getAttribute('aria-label'), 'The rooftop'); await page.locator('#liftPanel button[data-level="R"]').click();
  await page.waitForFunction(() => { const s = window.__onfoot.schefller(); return s.id === 'R' && s.lift.open === 1; }, null, { polling: 'raf' }); const ride = (await S()).ride.s; assert(ride <= 9, `${ride.toFixed(1)} s from the button to open doors`);
  await go('out on the deck', -4.6, -101); await shot(page, 'roof-1-out'); let s = await S(); assert(s.state === 'roof' && Math.abs(s.y - 17.6) < 0.02, JSON.stringify([s.state, s.y]));
  await go('into the pool', -16, -112); s = await S(); assert(Math.abs(s.y - 16.4) < 0.1, `in the pool at ${s.y}`); await shot(page, 'roof-2-pool'); await go('along the pool and out by the shelf', -21.2, -128);
  await say('the bar'); const at = await O(() => window.__onfoot.schefllerTest.bar()); await go('to the bar', at.x, at.z); await press('Order'); assert((await O(() => window.__onfoot.sheet())).open); await shot(page, 'roof-3-sheet'); await page.locator('#menuItems button').first().click();
  await page.waitForFunction(() => window.__onfoot.schefller().roof.order?.stage === 'ready'); await shot(page, 'roof-4-served'); await press('Pick up'); s = await S(); assert(s.roof.served === 1 && s.roof.order === null); const held = await O(() => window.__onfoot.stats().holding); assert(held, 'nothing in your hand');
  await say('a seat'); const seat = await O(() => window.__onfoot.schefllerTest.seat('daybeds')); await go('to a daybed', seat.x, seat.z); await press('Sit'); await page.waitForTimeout(1500); await shot(page, 'roof-5-seat'); assert((await O(() => window.__onfoot.actions())).includes('Stand'));
  await say('back to the car from the roof'); const t0 = (await S()).t; await page.locator('#car').click();
  // (in the page's own seconds, as the Node walk: a slow machine draws fewer frames of the same walk, and it must not take longer)
  await page.waitForFunction((a) => { const q = window.__onfoot.schefller(); return q.id === 'street' || q.t - a > 90; }, t0, { timeout: 1500000, polling: 250 }); const home = await S(); assert.equal(home.id, 'street', `still on ${home.id} after 90 s`); await page.waitForFunction(() => window.__onfoot.actions().includes('Drive') || (!window.__onfoot.pos().moving && window.__onfoot.schefller().errand === null), null, { timeout: 1500000 }); await shot(page, 'roof-6-street');
  return `${ride.toFixed(1)} s to the roof, ${(home.t - t0).toFixed(0)} s from the seat to the pavement, holding ${held}; deck built in ${s.roof.ms} ms, longest step ${s.roof.longest} ms`;
}
/** without it: from five, the lift says why and stays, the stairs end at a shut glass door, and the Car button still works */
async function lockedJourney(page) {
  const O = (f, a) => page.evaluate(f, a), S = () => O(() => window.__onfoot.schefller()), go = async (x, z) => { assert(await O(([a, b]) => window.__onfoot.tap(a, b), [x + GX, z + GZ])); await page.waitForFunction(() => !window.__onfoot.pos().moving, null, { polling: 100 }); };
  await O(() => { window.__ticks.on = false; localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ owned: [], equipped: {} })); window.__onfoot.schefllerTest.put('5', -4.6, -99.1); }); await page.waitForFunction(() => window.__onfoot.schefller().lift.open === 1); await O(() => { window.__ticks.cut = window.__ticks.list.length; window.__ticks.on = true; window.__ticks.where = 'no key: the lift'; });   // (the test itself built the building and put you there: the watch starts again after it)
  await go(-4.6, -96.7);
  await page.waitForFunction(() => window.__onfoot.schefller().why); assert.match(await page.locator('#liftPanel button[data-level="R"]').getAttribute('aria-label'), /Needs the Rooftop Key/); await page.locator('#liftPanel button[data-level="R"]').click(); await page.waitForTimeout(500); let s = await S(); assert(s.id === '5' && s.lift.mode !== 'moving' && s.lift.to === null, JSON.stringify(s.lift)); assert((await O(() => document.body.innerText)).includes('You need the Rooftop Key')); await shot(page, 'nokey-1-lift');
  await O(() => { window.__ticks.where = 'no key: the stairs'; }); await go(-0.4, -98.9); await page.locator('#act.on, #act2.on').filter({ hasText: /^Up$/ }).click(); await page.waitForFunction(() => window.__onfoot.schefller().id === 'R' && !window.__onfoot.pos().moving); await page.waitForTimeout(600); s = await S(); assert(s.locked, 'the glass door is open'); await shot(page, 'nokey-2-glass');
  const z = await O(async () => { const o = window.__onfoot; o.look(180, 0); for (const type of ['keydown']) dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', key: 'w', bubbles: true })); await new Promise((r) => setTimeout(r, 2500)); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true })); return o.pos().z; }); assert(z - GZ > -98, `through the glass, at ${z - GZ}`);
  await O(() => { window.__ticks.where = 'no key: back to the car'; }); await page.locator('#car').click(); await page.waitForFunction(() => window.__onfoot.schefller().id === 'street', null, { timeout: 420000 });
}
if (only.includes('roof')) {
  const { browser, page, errors } = await open(`${PAGE}?hint=0&quality=${quality}`, [[watchTicks], [haveKey]]);
  try {
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 300 }); await page.evaluate(([d, h]) => { window.__onfoot.setClock(d, h); window.__onfoot.go(-5150, -8436); }, [day, +hour]); await page.waitForTimeout(3000);
    await page.evaluate(() => { window.__ticks.on = true; }); await check(`roof ${quality}: street, lobby, lift to the roof, the pool, a drink, a seat, back to the street`, () => roofJourney(page)); await check(`roof ${quality}: without the key the lift and the glass door stay shut, and you can always leave`, () => lockedJourney(page)); await rules(page, `roof ${quality}`); await check(`roof ${quality}: no errors on the page`, () => assert.deepEqual(errors, []));
  } finally { await browser.close(); }
}
if (only.includes('drive')) {
  const { guardJourney } = await import('./one-drive-guard.mjs'), style = quality === 'low' ? 'retro' : 'standard', q = quality === 'hd' ? 'high' : quality;
  const { browser, page, errors } = await open(GAME, [[watchTicks], [({ quality, style }) => { localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality, style, adaptive: false, qualityChosen: true, start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear' })); localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] })); }, { quality: q, style }]], true);
  try {
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu')); await page.getByRole('radio', { name: /Free Drive/ }).click(); await page.getByRole('button', { name: 'Start run', exact: true }).click(); await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
    // (as tests/anaheim-park.mjs: eastbound in the aisle, rolling up beside the reserved bay at Diamond Boulevard)
    await page.evaluate(async () => { const g = window.__game; await g.warmIdle(); g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7); g.placeCar(g.city.graph.links[880].path(), 58, 1, 3); g.stream(300); g.fastForward(0.55, { steer: 0.22 }); g.input.clear(); g.stream(300); for (let i = 0; i < 40 && g.phys.vx > 1; i++) g.fastForward(0.05, { brake: 1 }); g.input.clear(); });
    await page.evaluate(guardJourney); await page.evaluate(() => { window.__ticks.on = true; window.__ticks.where = 'parking'; }); await page.tap('.venue-prompt:not(.street-prompt) .vp-key'); await page.waitForSelector('.venue-park .getout'); const pose = await page.evaluate(() => { const p = window.__game.phys; return [p.x, p.z, p.psi]; });
    await page.waitForFunction(() => window.__onfoot, null, { timeout: 600000 }); await page.waitForTimeout(3000); await page.evaluate(() => { window.__ticks.where = 'getting out'; }); await page.tap('.venue-park .getout'); await page.waitForFunction(() => window.__game.venue()?.phase === 'foot' && window.__onfoot?.ready);
    await check(`drive ${quality}: out of the car, across Orangewood, in, lift to 3, stairs to 4, back to the car`, () => journey(page, '#onfoot-host '));
    await check(`drive ${quality}: and away`, async () => {
      await page.evaluate(() => { window.__ticks.where = 'getting in'; }); await page.waitForFunction(() => window.__onfoot.actions().includes('Drive')); await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap(); await page.waitForFunction(() => !window.__game.venue() && !window.__onfoot && !document.querySelector('#onfoot-host'));
      const n = await page.evaluate(() => { window.__ticks.where = 'away'; const g = window.__game, p = g.phys; return { f: g.frames, pose: [p.x, p.z, p.psi] }; }); await page.waitForFunction((f) => window.__game.frames > f + 5, n.f); assert(Math.hypot(...n.pose.map((v, i) => v - pose[i])) < 0.05, `the car moved: ${n.pose} from ${pose}`);
      const guard = await page.evaluate(() => window.driveWatch()); const moved = await page.evaluate(async () => { const g = window.__game, x = g.phys.x, z = g.phys.z; g.fastForward(2.5, { throttle: 0.6 }); return Math.hypot(g.phys.x - x, g.phys.z - z); }); assert(moved > 2, `the car went ${moved.toFixed(1)} m`); await shot(page, 'drive-away'); return `guard ${JSON.stringify(guard)}`;
    });
    await rules(page, `drive ${quality}`); await check(`drive ${quality}: no errors on the page`, () => assert.deepEqual(errors, []));
  } finally { await browser.close(); }
}
console.log(failed ? `${failed} FAILED` : 'ALL PASS'); process.exit(failed ? 1 : 0);
