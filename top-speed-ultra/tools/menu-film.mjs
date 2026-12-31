// The main menu's film (src/ui/menu/Film.tsx): every shot's frames, drawn by the game itself on the neon avenue (East Lincoln Avenue, from
// the "Anaheim: Harbor Blvd" start) at night in the rain, on High.
//
//   node tools/menu-film.mjs street <game.html> <work dir> [--only=rear,wheel,...] [--sub=9] [--frames=0,20,40]
//        the street alone for each shot, the camera on its move: SUB pictures inside each frame's open shutter, added up as light
//   node tools/menu-film.mjs car <game.html> <work dir> --car=rossini-scarlatta[,rossini-gt,...] [--body=oc_vespera] [--only=...] [--frames=...]
//        the car alone for each frame, by the same camera, mirroring the street round it (the game's own reflection probe): in white
//        paint, in black paint, where its paint, wheels and lamps are, and what the wet road mirrors of it
//   python3 tools/menu-film.py ...   puts the two together and writes the files the menu ships (see there)
//
// Both read SHOTS below, the one place a shot is written down. Run `car` again after a change to a car's shape; a change to a
// shot's camera needs both, for every car. Measured 2026-12-28 on four shared cores with no GPU: the page and the district up in 3 to 5
// minutes; the street about 8.5 s a frame (29 minutes for its 207); a car about 4.3 s a frame (15 minutes each). `--frames=0,20,40`
// on `car` draws a few frames only, enough to see where the car stands before the long passes.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const FPS = 15, SHUTTER = 0.5, OUT = [656, 400], DRAW = [820, 500];
// A shot: how long it runs (s), how fast the car goes (m/s) and where along the road it starts (m past the mark; the avenue is
// 262 m long), and the camera at its start and end, in the car's own frame (x to its right, y up, z back): the eye, what it looks
// at, the lens (vertical degrees), where on the picture that point stands (0 to 1 across and down), and a roll (degrees). `sub` is how many moments of
// the street go into a frame (more where it moves fast across the picture). `ease` 0 is
// a steady move (a camera on a car), 1 eases in and out (a crane). `hand` is how much the camera breathes (m at the aim).
export const SHOTS = {
  // (the car keeps to the part of the picture the menu leaves free at every size: right of 0.55 across, between 0.37 and 0.76 down;
  // tests/home-street.mjs measures it against the logo, the route, the buttons and the words)
  // behind and to the left, the avenue opening ahead, coming down and in on the tail
  rear:  { secs: 3.0, v: 23, d: 14, sub: 9, ease: 0.6, hand: 0.012, from: { eye: [-3.5, 1.6, 9.75], at: [0, 0.6, 0], fov: 32, c: [0.77, 0.52], roll: 0 }, to: { eye: [-2.4, 0.54, 6.85], at: [0, 0.6, -0.3], fov: 34, c: [0.745, 0.53], roll: 0 } },
  // at the road beside the front wheel, the street streaming across behind it
  wheel: { secs: 2.4, v: 26, d: 150, sub: 9, ease: 0.2, hand: 0.02, from: { eye: [-4.4, 0.24, -3.6], at: [-0.9, 0.42, -1.5], fov: 44, c: [0.79, 0.6], roll: -1.5 }, to: { eye: [-4.2, 0.22, -2.3], at: [-0.9, 0.42, -1.4], fov: 44, c: [0.78, 0.6], roll: -3 } },
  // high behind, the crane coming down and round as the street opens up ahead
  crane: { secs: 3.2, v: 23, d: 165, sub: 9, ease: 0.8, hand: 0.01, from: { eye: [-4.6, 5.2, 12.4], at: [0, 0.5, -3], fov: 32, c: [0.78, 0.48], roll: 2 }, to: { eye: [-2.86, 2.04, 8.5], at: [0, 0.5, -1.5], fov: 32, c: [0.785, 0.48], roll: 0 } },
  // ahead of it, the lamps coming at the lens, drifting across the nose
  front: { secs: 2.8, v: 23, d: 95, sub: 9, ease: 0.4, hand: 0.012, from: { eye: [3.6, 0.42, -7.6], at: [0, 0.55, 0], fov: 32.5, c: [0.78, 0.55], roll: 0 }, to: { eye: [1.9, 0.62, -6.7], at: [0, 0.55, 0], fov: 34.5, c: [0.755, 0.55], roll: 0 } },
  // a slower camera in the next lane: the car comes up, goes by and pulls away, the lens turning with it (`cut`: shown for 2 s of
  // its 2.4; after that the lens runs through the median's planting)
  by:    { secs: 2.4, cut: 30, v: 21, d: 118, sub: 13, ease: 0, hand: 0.03, from: { eye: [-6.4, 0.55, -15], at: [0, 0.55, 0], fov: 58, c: [0.765, 0.56], roll: 1.5 }, to: { eye: [-6.4, 0.55, 9], at: [0, 0.55, 0], fov: 58, c: [0.765, 0.56], roll: -1.5 } },
};
export const ORDER = Object.keys(SHOTS);   // (the order they play in, as menu-film.py has it: no two that follow each other are from the same side of the car)
export const framesOf = (n) => SHOTS[n].cut ?? Math.round(SHOTS[n].secs * FPS);
const mix = (a, b, k) => a + (b - a) * k, mixes = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
/** the camera of shot `n` at `t` seconds, and how far down the road the car is */
export function at(n, t) {
  const s = SHOTS[n], u = Math.min(1, Math.max(0, t / s.secs)), k = mix(u, u * u * (3 - 2 * u), s.ease), a = s.from, b = s.to;
  const h = s.hand, sway = [h * (Math.sin(t * 2.3 + 1) + 0.5 * Math.sin(t * 5.1)), h * 0.7 * (Math.sin(t * 2.9 + 2) + 0.4 * Math.sin(t * 6.3)), 0];
  return { eye: mixes(a.eye, b.eye, k), at: mixes(a.at, b.at, k).map((v, i) => v + sway[i]), fov: mix(a.fov, b.fov, k), c: mixes(a.c, b.c, k), roll: mix(a.roll, b.roll, k), d: s.d + s.v * t };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
const [mode, game, work] = process.argv.slice(2), opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
if (!['street', 'car'].includes(mode) || !game || !work) throw Error('usage: menu-film.mjs street|car <game.html> <work dir> [--car=id] [--body=id] [--only=shots] [--frames=list] [--sub=n]');
const only = opt('only', ORDER.join()).split(','), car = opt('car', 'rossini-scarlatta'), body = opt('body', ''), truth = opt('truth', ''), SUBS = +opt('sub', 0), pickF = opt('frames', ''), [W, H] = DRAW;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], b = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
// (the page marked as the owner's test build lends every body: a fitted one is worn the way a player wears it)
await ctx.addInitScript(([car, body]) => {
  localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.ownerCar', car);
  // (a fitted body is worn the way a player wears it: owned and equipped, on the car it is made for)
  if (body) { localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: [...new Set(['rossini-gt', car])], car }));
    localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: [body], equipped: { body } })); }
  localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'high', style: 'standard', look: 'hd', v: 9, qualityChosen: true, adaptive: false, graphicsCheck: 'done', start: 'Anaheim: Harbor Blvd', density: 'light', time: 'night', weather: 'rain', owner: true }));
}, [car.split(',')[0], body]);
const p = await ctx.newPage(); p.setDefaultTimeout(2400000); p.on('pageerror', (e) => console.log('page error', e.message));
await p.goto(pathToFileURL(path.resolve(game)).href + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
await p.addStyleTag({ content: '.app > :not(.stage){visibility:hidden!important}' });
await p.evaluate(() => { window.__game.start('free', 'Anaheim: Harbor Blvd', null, { explicitStart: true }).catch?.(() => {}); });
await p.waitForFunction(() => window.__game.inAnaheim && !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 500 });
console.log(await p.evaluate(([W, H]) => {
  const g = window.__game, V = g.camera.position.constructor; g.setPaused(true);
  const q = g.city.graph.locate(-7716, -12917, 1.85); g.traffic.cars.length = 0; g.placeCar(q.path, Math.max(2, q.s - 10), q.path.laneOf(q.d), 0); g.stream(25); g.setCam('chase');
  g.setPaused(false); g.fastForward(1.5, {}, 0); g.setPaused(true); g.stream(25); g.env.set('night', 'rain', true); g.env.flushEnv();
  const L = { path: q.path, s: q.s, lane: q.path.laneOf(q.d), now: performance.now() };
  cancelAnimationFrame(g.raf); const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => (f === g.frame ? 0 : raf(f));
  const F = window.__F = { bare: false, cam: null };
  /** the car `d` metres past the mark, at the film's time `t` */
  F.place = (d, t) => { g.traffic.cars.length = 0; g.placeCar(L.path, L.s + d, L.lane, 0); g.stream(25); g.time = 100 + t; g.last = L.now; g.car.update(0, 1, g.phys, false, g.time, g.path); g.car.root.updateMatrixWorld(true); };
  /** the camera where the shot has it (c), or under the road looking up at the same thing (mirror: what the wet road shows) */
  F.aim = (c, mirror = false) => {
    const cam = g.camera, M = g.car.root.matrixWorld, k = mirror ? -1 : 1, eye = new V(c.eye[0], c.eye[1] * k, c.eye[2]), to = new V(c.at[0], c.at[1] * k, c.at[2]);
    const f = to.clone().sub(eye).normalize(), right = new V().crossVectors(f, new V(0, k, 0)).normalize(), r = c.roll * Math.PI / 180;
    const up = new V(0, 1, 0).multiplyScalar(Math.cos(r)).addScaledVector(right, Math.sin(r) * k);
    cam.position.copy(eye.applyMatrix4(M)); cam.up.copy(up.transformDirection(M)); cam.fov = c.fov; cam.aspect = W / H; cam.near = 0.05; cam.updateProjectionMatrix(); cam.lookAt(to.applyMatrix4(M)); cam.updateMatrixWorld(true);
    const e = cam.projectionMatrix.elements; e[8] -= c.c[0] * 2 - 1; e[9] += (c.c[1] * 2 - 1) * k; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  };
  const was = g.composer.render.bind(g.composer);
  g.composer.render = (dt) => { if (g.env.rainLines) g.env.rainLines.visible = false; if (F.bare) for (const o of g.car.root.children) if (o !== g.car.pool) o.visible = false; if (F.cam) F.aim(F.cam); was(dt); };
  // light added up as light: each picture's bytes to linear, summed, and back
  const LIN = new Float32Array(256).map((_, i) => (i / 255) ** 2.2), cv = g.renderer.domElement;
  F.read = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.drawImage(cv, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; };
  F.sum = () => ({ a: new Float32Array(W * H * 3), n: 0 });
  F.add = (s, d) => { const a = s.a; for (let i = 0, j = 0; i < a.length; i += 3, j += 4) { a[i] += LIN[d[j]]; a[i + 1] += LIN[d[j + 1]]; a[i + 2] += LIN[d[j + 2]]; } s.n++; };
  F.tile = (x, s, ox) => { const im = x.createImageData(W, H), o = im.data, a = s.a, k = 1 / s.n; for (let i = 0, j = 0; i < a.length; i += 3, j += 4) { o[j] = 255 * (a[i] * k) ** (1 / 2.2) + 0.5; o[j + 1] = 255 * (a[i + 1] * k) ** (1 / 2.2) + 0.5; o[j + 2] = 255 * (a[i + 2] * k) ** (1 / 2.2) + 0.5; o[j + 3] = 255; } x.putImageData(im, ox, 0); };
  F.raw = (x, d, ox) => { const im = x.createImageData(W, H); im.data.set(d); x.putImageData(im, ox, 0); };
  F.sheet = (n) => { const c = document.createElement('canvas'); c.width = W * n; c.height = H; return [c, c.getContext('2d')]; };
  return JSON.stringify({ road: q.path.label, s: q.s, len: q.path.len, lane: L.lane, car: g.carId, body: g.bodyOn(g.carId), buffer: [cv.width, cv.height] });
}, [W, H]));
const list = (n) => (pickF ? pickF.split(',').map(Number) : [...Array(framesOf(n)).keys()]), name = (f) => 'f' + String(f).padStart(3, '0');
const save = (file, url) => writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));

// the street alone
if (mode === 'street') for (const n of only) {
  const dir = `${work}/street/${n}`; mkdirSync(dir, { recursive: true });
  for (const f of [list(n)[0], ...list(n)]) {                                    // (the first one twice: its programs and maps)
    const t0 = Date.now(), SUB = (SUBS || SHOTS[n].sub) | 1, cams = [...Array(SUB).keys()].map((j) => at(n, (f + (j + 0.5) / SUB * SHUTTER) / FPS));   // (an odd count: the middle one is the moment the car is drawn at)
    save(`${dir}/${name(f)}.jpg`, await p.evaluate(([cams, t]) => {
      const g = window.__game, F = window.__F, s = F.sum(); F.bare = true;
      const [c, x] = F.sheet(2); let k = 0;
      for (const cam of cams) { F.place(cam.d, t); F.cam = cam; g.updateCamera(1); g.frame(F.now ??= performance.now()); const d = F.read(); F.add(s, d); if (k++ === cams.length >> 1) F.raw(x, d, c.width / 2); }
      F.tile(x, s, 0); return c.toDataURL('image/jpeg', 0.95);   // (the frame, and beside it its middle moment alone: what the car's own pictures are taken against)
    }, [cams, f / FPS]));
    if (f % 10 === 0) console.log(n, f, Date.now() - t0, 'ms');
  }
}

// the car, by the same camera at the middle of each frame's shutter. Sheet A, the whole picture as the game draws it: the car in white
// paint | in black paint (what is left is what its lacquer mirrors, whatever the paint). Sheet B, the car alone in flat colours: its
// outline (red), paint (green) and wheels (blue) | its tail lamps (red), headlamps (green) and running lights (blue) | the same lamps
// seen in the wet road (the camera under the road, looking up) with the car's outline there in blue
if (mode === 'car') for (const [i, id] of car.split(',').entries()) {
  const dir0 = `${work}/car/${body || id}`;
  // (several cars in one page: the next one is chosen the way the garage chooses it, and two frames are drawn to settle it)
  if (i) console.log(await p.evaluate((id) => { const g = window.__game, F = window.__F; g.chooseOwnerCar(id); g.applyCarChoice(); F.place(20, 0); F.bare = false; F.cam = null; g.setCam('chase');
    // (and half a second of the game itself, so that all a tick gives a car is given: its lamps at the night's level, above all)
    g.setPaused(false); g.fastForward(0.5, {}, 0); g.setPaused(true); g.env.set('night', 'rain', true); g.env.flushEnv(); F.place(20, 0);
    for (let k = 0; k < 2; k++) { g.updateCamera(1); g.frame(F.now); } return `${id}: ${g.carId}, lamps ${g.car.lampsOn} (${g.car.mats.lamp?.emissiveIntensity})`; }, id));
  console.log(await p.evaluate(() => {
    const g = window.__game, F = window.__F, S = g.scene, root = g.car.root;
    const K = F.kit = { hid: [], vis: [] };
    const skip = (o) => /contact-shadow|stones|pits|brakeGlow|ember|pool/.test(o.name) || /brakeGlow/.test(o.material?.name ?? '') || o === g.car.pool || o.material?.blending === 2;
    const isPaint = (name, m) => /paint/i.test(name) && !/rimPaint/i.test(name) && m?.name === 'paint';
    K.paint = (hex) => { g.car.configure({ ...g.car.config, paint: hex, finish: null }); };
    // everything but the car out of the picture, the car in flat colours, and back
    K.alone = (on) => {
      if (on) { K.all = []; root.traverse((o) => { if (o.isMesh) K.all.push(o); });
        K.Basic ??= K.all.find((o) => o.material?.type === 'MeshBasicMaterial').material.constructor; const flat = (c) => new K.Basic({ color: c, toneMapped: false, side: 2, fog: false });
        K.mats ??= { cut: [flat(0xff0000), flat(0xffff00), flat(0xff00ff)], lamp: [flat(0), flat(0xff0000), flat(0x00ff00), flat(0x0000ff)], under: [flat(0x0000ff), flat(0xff00ff), flat(0x00ffff), flat(0x0000ff)] };
        K.inWheel = new Set(); for (const w of g.car.wheels) w.steer.traverse((o) => K.inWheel.add(o));
        for (let q = root; q && q !== S; q = q.parent) for (const o of q.parent.children) if (o !== q && !o.isLight && o.visible) { K.hid.push(o); o.visible = false; }
        K.bg = S.background; K.fog = S.fog; S.background = null; S.fog = null; K.vis = K.all.map((o) => [o, o.visible, o.material]); for (const o of K.all) if (skip(o)) o.visible = false; K.shown = new Set(K.all.filter((o) => o.visible)); }
      else { for (const o of K.hid) o.visible = true; K.hid.length = 0; S.background = K.bg; S.fog = K.fog; for (const [o, v, m] of K.vis) { o.visible = v; o.material = m; } }
    };
    const lampOf = (n) => (/^tail$/.test(n) ? 1 : /^(lamp|emblem)$/.test(n) ? 2 : /^led$/.test(n) ? 3 : 0);
    K.as = (kind) => { for (const [o, , m] of K.vis) if (K.shown.has(o)) o.material = kind === 'cut' ? K.mats.cut[isPaint(o.name, m) ? 1 : K.inWheel.has(o) ? 2 : 0] : K.mats[kind][lampOf(o.name)]; };
    const R = g.renderer, cv = R.domElement, pr = R.getPixelRatio();
    K.draw = (c, mirror) => { F.aim(c, mirror); R.setRenderTarget(null); R.setScissorTest(false); R.setViewport(0, 0, cv.width / pr, cv.height / pr); R.setClearColor(0, 1); R.clear(true, true, true); R.render(S, g.camera); return F.read(); };
    K.whole = (c) => { F.bare = false; F.cam = c; g.updateCamera(1); g.frame(F.now ??= performance.now()); return F.read(); };
    const names = new Set(); root.traverse((o) => { if (o.isMesh) names.add(o.name + ':' + (o.material?.name ?? '')); });
    return JSON.stringify({ lamps: [g.car.lampsOn, g.car.mats.lamp?.emissiveIntensity], names: [...names].join(' ').slice(0, 600), wheels: g.car.wheels.map((w) => [w.front, +w.r.toFixed(2)]) });
  }));
  for (const n of only) {
    const dir = `${dir0}/${n}`; mkdirSync(dir, { recursive: true });
    for (const f of [list(n)[0], ...list(n)]) {
      const t0 = Date.now(), c = at(n, (f + 0.5 * SHUTTER) / FPS);
      const r = await p.evaluate(([c, t, f, hex]) => {
        const g = window.__game, F = window.__F, K = F.kit, T = [performance.now()], lap = () => T.push(performance.now());
        const [A, ax] = F.sheet(2), [B, bx] = F.sheet(3), w = A.width / 2;
        F.place(c.d, t); for (const s of g.car.wheels) s.spin.rotation.x = -f * 0.5;
        K.paint(0xffffff); g.probeFlush(); lap(); F.raw(ax, K.whole(c), 0); lap();
        K.paint(0x000000); F.raw(ax, K.whole(c), w); lap();
        K.alone(true); K.as('cut'); F.raw(bx, K.draw(c), 0); K.as('lamp'); F.raw(bx, K.draw(c), w); K.as('under'); F.raw(bx, K.draw(c, true), 2 * w); K.alone(false); lap();
        // each wheel's place on the picture: its middle, and its radius along the car and upward (the python turns it inside these)
        F.aim(c); const V = g.camera.position.constructor, px = (v) => { v.project(g.camera); return [+((v.x + 1) / 2 * w).toFixed(1), +((1 - v.y) / 2 * A.height).toFixed(1)]; };
        const wheels = g.car.wheels.map((s) => { s.spin.updateWorldMatrix(true, false); const M = s.spin.matrixWorld, o = new V().setFromMatrixPosition(M), R = g.car.root.matrixWorld, fw = new V(0, 0, 1).transformDirection(R), up = new V(0, 1, 0).transformDirection(R), behind = o.clone().sub(g.camera.position).dot(g.camera.getWorldDirection(new V())) < 0.2; return behind ? null : { c: px(o.clone()), f: px(o.clone().addScaledVector(fw, s.r)), u: px(o.clone().addScaledVector(up, s.r)) }; }).filter(Boolean);
        let truth = ''; if (hex) { K.paint(parseInt(hex, 16)); const [C, cx] = F.sheet(1); F.raw(cx, K.whole(c), 0); truth = C.toDataURL('image/jpeg', 0.95); }
        return [A.toDataURL('image/jpeg', 0.95), B.toDataURL('image/png'), T.slice(1).map((v, i) => Math.round(v - T[i])), wheels, truth];
      }, [c, f / FPS, f, truth]);
      save(`${dir}/${name(f)}-a.jpg`, r[0]); save(`${dir}/${name(f)}-b.png`, r[1]); writeFileSync(`${dir}/${name(f)}.json`, JSON.stringify({ wheels: r[3] })); if (r[4]) save(`${dir}/${name(f)}-truth.jpg`, r[4]);
      if (f % 10 === 0) console.log(body || id, n, f, Date.now() - t0, 'ms', r[2].join(' '));
    }
  }
  if (!pickF && only.length === ORDER.length) writeFileSync(`${work}/drawn-${body || id}`, '');   // (all of it drawn: the packer may start on it)
}
await b.close();
}
