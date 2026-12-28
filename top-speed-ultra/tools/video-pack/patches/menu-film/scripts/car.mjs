// the car's layers for each angle, by the same camera: white paint under the street's own light, its outline, where the paint is,
// what the wet road mirrors, and PH phases of the neon passing over it, the wheels turning
import { street } from './lib.mjs'; import { ANGLES, setup, W, H } from './cam.mjs'; import { mkdirSync, writeFileSync } from 'node:fs';
const [car = 'rossini-scarlatta', only = 'rear,side,front,crane'] = process.argv.slice(2), PH = 12, dir = `/tmp/hero/car/${car}`; mkdirSync(dir, { recursive: true });
const { b, p } = await street({ w: W, h: H, car });
await p.evaluate(() => { const g = window.__game; g.car.configure({ ...g.car.config, paint: 0xffffff }); });
for (const n of only.split(',')) {
  await setup(p, n, W, H);
  const r = await p.evaluate(async ([W, H, PH, d]) => {
    const g = window.__game, R = g.renderer, S = g.scene, out = {}; window.__at(d); g.updateCamera(1); g.frame(window.__L.now);
    const root = g.car.root, V = g.camera.position.constructor, all = []; root.traverse((o) => { if (o.isMesh) all.push(o); });
    const Basic = all.find((o) => o.material?.type === 'MeshBasicMaterial').material.constructor, Phys = all.find((o) => o.material?.type === 'MeshPhysicalMaterial').material.constructor;
    let Tex = null; S.traverse((o) => { if (Tex || !o.material) return; for (const m of [o.material].flat()) for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) { let q = m[k] && Object.getPrototypeOf(m[k]); while (q && !Object.prototype.hasOwnProperty.call(q, 'transformUv')) q = Object.getPrototypeOf(q); if (q) Tex = q.constructor; } });
    // the car alone
    const hid = []; for (const o of S.children) { let has = false; o.traverse((x) => { if (x === root) has = true; }); if (!has && !o.isLight && o.visible) { hid.push(o); o.visible = false; } }
    for (let q = root.parent; q && q !== S; q = q.parent) for (const o of q.children) { let has = false; o.traverse((x) => { if (x === root) has = true; }); if (!has && !o.isLight && o.visible) { hid.push(o); o.visible = false; } }
    const bgWas = S.background, fogWas = S.fog; S.background = null; S.fog = null;
    const skip = (o) => /contact-shadow|stones|pits|brakeGlow|ember|pool/.test(o.name) || /brakeGlow/.test(o.material?.name ?? '') || o === g.car.pool || o.material?.blending === 2;
    const vis = all.map((o) => [o, o.visible, o.material]); for (const o of all) if (skip(o)) o.visible = false;
    const cv = R.domElement, pr = R.getPixelRatio();
    const shot = (mirror = false) => { window.__aim(mirror); R.setRenderTarget(null); R.setScissorTest(false); R.setViewport(0, 0, cv.width / pr, cv.height / pr); R.setClearColor(0, 1); R.clear(true, true, true); R.render(S, g.camera); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.drawImage(cv, 0, 0, W, H); return c; };
    const png = (c) => c.toDataURL('image/png');
    const spins = g.car.wheels.map((w) => w.spin), spin0 = spins.map((s) => s.rotation.x);
    // several spokes' places added up: a wheel at speed
    const SPOKE = Math.PI * 2 / 5, turned = (k, mirror = false, N = 8, open = .55) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); for (let i = 0; i < N; i++) { spins.forEach((s, j) => { s.rotation.x = spin0[j] - (k + open * i / N) * SPOKE; }); const f = shot(mirror); x.globalAlpha = 1 / (i + 1); x.drawImage(f, 0, 0); } return c; };
    out.rgb = png(turned(0)); out.mirror = png(turned(0, true, 3));
    const white = new Basic({ color: 0xffffff, toneMapped: false, side: 2, fog: false }), black = new Basic({ color: 0, toneMapped: false, side: 2, fog: false });
    const shown = all.filter((o) => o.visible); for (const o of shown) o.material = white; out.cut = png(shot()); out.mcut = png(shot(true));
    const isPaint = (o, m) => /paint/i.test(o.name) && !/rimPaint/i.test(o.name) && m.name === 'paint';
    for (const [o, , m] of vis) if (shown.includes(o)) { o.material = isPaint(o, m) ? white : black; } out.paint = png(shot());
    const inWheel = new Set(); for (const w of g.car.wheels) w.steer.traverse((o) => inWheel.add(o));
    for (const o of shown) o.material = inWheel.has(o) ? white : black; out.wheel = png(shot());
    for (const [o, , m] of vis) if (shown.includes(o)) o.material = /^(lamp|led|tail|emblem|reverse)$/.test(o.name) ? white : black; out.lamps = png(shot());
    for (const [k, re] of [['led', /^led$/], ['tail', /^tail$/], ['head', /^(lamp|emblem)$/]]) { for (const [o] of vis) if (shown.includes(o)) o.material = re.test(o.name) ? white : black; out[k] = png(shot()); }
    // the neon: signs and tubes on both kerbs, lamps over the road, all PERIOD metres apart, seen from the car; mirrored in black lacquer
    const EW = 1024, EH = 512, PERIOD = 14, dirs = [], M = root.matrixWorld, q = new V(), o0 = new V(0, 0, 0).applyMatrix4(M);
    const inv = M.clone().invert(); const D = new Float32Array(EW * EH * 3);
    for (let y = 0, i = 0; y < EH; y++) for (let x = 0; x < EW; x++, i += 3) { const u = (x + .5) / EW, v = 1 - (y + .5) / EH, ph = (u - .5) * 2 * Math.PI, th = (v - .5) * Math.PI; q.set(Math.cos(ph) * Math.cos(th), Math.sin(th), Math.sin(ph) * Math.cos(th)).transformDirection(inv); D[i] = q.x; D[i + 1] = q.y; D[i + 2] = q.z; }
    const SG = [[0, 1.2, 3.1, 5.4, [255, 40, 170]], [0, 5.2, 1.0, 9, [40, 235, 255]], [0, 8.4, 3.0, 4.4, [140, 70, 255]], [0, 11.6, 1.4, 7.4, [255, 150, 60]], [1, .6, 1.2, 8.6, [60, 225, 255]], [1, 4.2, 3.4, 4.8, [255, 60, 90]], [1, 8.8, 1.1, 9.4, [255, 60, 210]], [1, 11.2, 2.6, 5, [110, 90, 255]]];
    const env = (k) => { const c = document.createElement('canvas'); c.width = EW; c.height = EH; const x = c.getContext('2d'), im = x.createImageData(EW, EH), a = im.data, off = k * PERIOD;
      for (let i = 0, j = 0; j < a.length; i += 3, j += 4) { const dx = D[i], dy = D[i + 1], dz = D[i + 2]; let r = 3, gg = 3, bb = 9; a[j + 3] = 255;
        if (Math.abs(dx) > .02) { const t = 8.5 / Math.abs(dx), y = 1 + dy * t, z = dz * t - off, s = dx < 0 ? 0 : 1, far = Math.max(0, 1 - Math.abs(dz * t) / 70); if (y > .2 && y < 13) { let zz = ((-z % PERIOD) + PERIOD) % PERIOD; for (const [sd, z0, wd, top, col] of SG) if (sd === s && zz >= z0 && zz < z0 + wd && y > 2.4 && y < top) { r = col[0] * far; gg = col[1] * far; bb = col[2] * far; } if (Math.abs(y - 5.9) < .09 || Math.abs(y - 1.5) < .07) { r = Math.max(r, (s ? 255 : 50) * far); gg = Math.max(gg, (s ? 60 : 230) * far); bb = Math.max(bb, 235 * far); } if (y > .4 && y < 2.2 && zz % 7 < 4.6) { r = Math.max(r, 120 * far); gg = Math.max(gg, 62 * far); bb = Math.max(bb, 58 * far); } } }
        if (dy > .05) { const t = 7.5 / dy, x0 = dx * t, z = dz * t - off, zz = ((-z % PERIOD) + PERIOD) % PERIOD, far = Math.max(0, 1 - Math.abs(dz * t) / 60); if (Math.abs(x0) < 2.6 && zz > 6 && zz < 7.1) { r = 235 * far; gg = 225 * far; bb = 255 * far; } if (Math.abs(Math.abs(x0) - 4.6) < .22) { r = Math.max(r, (x0 < 0 ? 40 : 255) * far); gg = Math.max(gg, (x0 < 0 ? 220 : 50) * far); bb = Math.max(bb, 225 * far); } }
        a[j] = r; a[j + 1] = gg; a[j + 2] = bb; }
      x.putImageData(im, 0, 0); const t = new Tex(c); t.mapping = 303; t.colorSpace = 'srgb'; t.needsUpdate = true; return t; };
    const lights = []; S.traverse((o) => { if (o.isLight && o.visible) { lights.push(o); o.visible = false; } }); const envWas = S.environment; S.environment = null;
    const lac = new Phys({ color: 0, metalness: 0, roughness: .07, ior: 2.1, envMapIntensity: 2.6, fog: false }), dull = new Phys({ color: 0, metalness: 0, roughness: .32, ior: 1.7, envMapIntensity: 1.8, fog: false }), glassy = new Phys({ color: 0, metalness: 0, roughness: .03, ior: 1.7, envMapIntensity: 2.2, fog: false });
    out.neon = []; out.wheels = [];
    for (let k = 0; k < PH; k++) { const e = env(k / PH); for (const m of [lac, dull, glassy]) { m.envMap = e; m.needsUpdate = true; }
      for (const [o, , m] of vis) if (shown.includes(o)) o.material = inWheel.has(o) ? (/tyre|rubber/i.test(o.name) ? black : dull) : isPaint(o, m) ? lac : /glass|frit|trim|mirror|carbon|aero/i.test(o.name) ? glassy : /lamp|led|tail/i.test(o.name) ? black : dull;
      out.neon.push(png(turned(k / PH, false, 3))); e.dispose(); if (k === 0) out.neonMirror = png(turned(0, true, 1)); }
    S.environment = envWas; for (const l of lights) l.visible = true;
    // the wheels in their own finish, each phase
    for (const [o, , m] of vis) if (shown.includes(o)) o.material = m;
    for (let k = 0; k < PH; k++) out.wheels.push(png(turned(k / PH, false, 5)));
    spins.forEach((s, j) => { s.rotation.x = spin0[j]; }); for (const [o, v, m] of vis) { o.visible = v; o.material = m; } for (const o of hid) o.visible = true; S.background = bgWas; S.fog = fogWas;
    out.info = shown.map((o) => o.name + ':' + (o.material.name || '')).join(' '); out.tex = !!Tex; return out;
  }, [W, H, PH, ANGLES[n].s]);
  const put = (k, u) => writeFileSync(`${dir}/${n}-${k}.png`, Buffer.from(u.split(',')[1], 'base64'));
  for (const [k, v] of Object.entries(r)) if (Array.isArray(v)) v.forEach((u, i) => put(k + String(i).padStart(2, '0'), u)); else if (typeof v === 'string' && v.startsWith('data:')) put(k, v);
  console.log(n, r.info.slice(0, 300));
}
await b.close(); console.log('DONE');
