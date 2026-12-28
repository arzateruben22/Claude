// The driver's hands after dark (2026-12-24: "every dark tone readable at night, Low and Ultra"). From the seat at night, for each driver, car and look:
// how bright their bare skin is (the middle one of its pixels, 0-255) against the cabin right beside it, each side. The skin is found by drawing the
// same still frame with and without it. A dark skin must stand off the cabin and still be darker than Jordy's in the same seat: no glow, no paler person.
// (2026-12-28) And a hand and its forearm are one arm: for the four with bare arms, in all six cars, the Halo and the OC Monarch, the back of each hand is at least 0.92 as bright as its
// forearm (Kate's right hand in the GT was 0.57 of it). The arm's own points give the places: 5 to 13 cm behind the wrist (as far as the picture shows, where that is less), the hand's back before it.
//   node --experimental-strip-types --no-warnings tests/night-hands.mjs [--game=page.html] [--quality=low,ultra] [--time=night] [--list=who:car,...] [--out=folder for the frames] [--say (measure only)]
// (The Halo's cabin is pale, about as light at night as a dark hand, which stands off it by its colour: there it need only be bright enough by itself.)
// who: a cast id, or driver-<m|f>-<closer|ace|wrench>-<skin 0..4> (the driver before a character is chosen); car: a car's id, vespera, halo or monarch (the owner's test build alone)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { venueBrowser } from './venue-browser.mjs';
import { fresh } from '../src/ultra/rules.ts';

const arg = (k, d) => process.argv.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, OUT = arg('out', ''), time = arg('time', 'night'), say = process.argv.includes('--say');
const GAME = resolve(arg('game', process.env.GAME_HTML ?? join(import.meta.dirname, '..', 'dist', 'top-speed-ultra.html')));
const BARE = ['mateo-reyes', 'marcus-bell', 'kate-morgan', 'danny-tran'], ONE_ARM = 0.92;
const CARS = ['rossini-gt', 'rossini-scarlatta', 'oc-hyper', 'vespera'], ARMED = [...CARS.flatMap((c) => BARE.slice(2).map((w) => `${w}:${c}`)), ...['rossini-corsa', 'vela-e', 'halo', 'monarch'].flatMap((c) => BARE.map((w) => `${w}:${c}`))], LIST = arg('list', CARS.flatMap((c) => ['mateo-reyes', 'marcus-bell', 'driver-f-closer-4', 'driver-m-wrench-3'].map((w) => `${w}:${c}`)).concat(ARMED).join(',')).split(',');
if (OUT) mkdirSync(OUT, { recursive: true });
let bad = 0; const F = new Set(['leila-farahani', 'jas-cruz', 'kate-morgan', 'luna']), b = await venueBrowser();
for (const quality of arg('quality', 'low,ultra').split(',')) {
  const cx = await b.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), pg = await cx.newPage(); pg.setDefaultTimeout(900000);
  pg.on('pageerror', (e) => { bad++; console.log('FAIL page error', String(e).slice(0, 300)); }); pg.on('console', (m) => { if (m.type() === 'error' && /shader|program/i.test(m.text())) { bad++; console.log('FAIL', m.text().slice(0, 600)); } });
  await pg.addInitScript(([l, s]) => {
    localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'hands-check', email: '', since: Date.now() })); for (const x of ['oc.ultra.sandbox.v1', 'oc.ultra.sandbox.v1.hands-check']) localStorage.setItem(x, JSON.stringify(l));
    localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' })); localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, year: 1990 })); localStorage.setItem('tsu.settings', JSON.stringify(s));
    let a = 7; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }, [{ ...fresh(Date.now() - 60000), owned: ['luna'] }, { quality, style: quality === 'low' ? 'retro' : 'standard', qualityChosen: true, v: 9, adaptive: false, density: 'none', time, weather: 'clear', handling: 0.35, character: 'mateo-reyes', packTest: true, graphicsCheck: 'done' }]);
  await pg.goto(pathToFileURL(GAME).href);
  await pg.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { polling: 500 });
  await pg.evaluate(async () => { const g = window.__game; await g.start('free', 'I-405 North', null, { explicitStart: true }); await g.warmIdle(); cancelAnimationFrame(g.raf); g.testHold = true;
    // (the middle of the frame, the wheel and the hands, over the whole canvas)
    const c = g.camera, [x0, y0, x1, y1] = [0.33, 0.6, 0.67, 1], sx = 1 / (x1 - x0), sy = 1 / (y1 - y0), ox = -(x0 + x1 - 1) * sx, oy = (y0 + y1 - 1) * sy, o = c.updateProjectionMatrix;
    c.updateProjectionMatrix = function () { o.call(this); const e = this.projectionMatrix.elements; for (let k = 0; k < 4; k++) { e[k * 4] = e[k * 4] * sx + ox * e[k * 4 + 3]; e[k * 4 + 1] = e[k * 4 + 1] * sy + oy * e[k * 4 + 3]; } this.projectionMatrixInverse.copy(this.projectionMatrix).invert(); }; });
  const jordy = {};
  for (const [n, it] of [LIST[0], ...LIST].entries()) {      // (the first one twice: the first picture after the start has no hands in it yet)
    const [w, car] = it.split(':');
    const r = await pg.evaluate(([w, c, f, bare]) => {
      const g = window.__game, dr = w.startsWith('driver') ? w.split('-') : null; g.setPaused(false);
      g.updateSettings({ ...g.settings, character: dr ? '' : w, presentation: dr ? dr[1] : f ? 'f' : 'm', ...(dr ? { driver: dr[2], skin: +dr[3] } : {}) }); if ((g.settings.character || '') !== (dr ? '' : w)) throw Error('not at the wheel: ' + w);
      const [on, body] = { vespera: ['rossini-corsa', 'oc_vespera'], halo: ['vela-e', 'oc_halo'], monarch: ['vela-e', 'oc_monarch'] }[c] ?? [c, ''], cf = { ...g.car.config, car: on }; g.car.planBodywork(body); g.style?.unstyle(g.car.root); g.car.configure(cf); g.style?.restyle(g.car.root); if (!!g.car.hover !== (c === 'halo' || c === 'monarch')) throw Error('not the car asked for: ' + c); g.setCam('cockpit'); g.camBlend = 1; g.traffic.cars.length = 0; g.placeCar(g.findMain('I-405 North'), 5200, 2, 28); g.phys.delta = 0; g.paused = true; g.car.arms.setPose('wheel', true);
      const cv = g.renderer.domElement, shot = (n = 1) => { for (let i = 0; i < n; i++) { g.updateCamera(1); g.draw(1e6 + i * 33, 0); } const s = document.createElement('canvas'); s.width = cv.width; s.height = cv.height; const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0); return { s, d: x.getImageData(0, 0, s.width, s.height).data }; };
      const A = shot(8), arms = g.car.arms.group.children.filter((m) => m.isMesh), skin = arms.find((m) => m.name === 'skin'), W = A.s.width, H = A.s.height; skin.visible = false; const B = shot(1); for (const m of arms) m.visible = false; const C = shot(1); for (const m of arms) m.visible = true;
      const off = (P, Q, i) => Math.abs(P[i] - Q[i]) + Math.abs(P[i + 1] - Q[i + 1]) + Math.abs(P[i + 2] - Q[i + 2]) > 14, lum = (i) => 0.2126 * A.d[i] + 0.7152 * A.d[i + 1] + 0.0722 * A.d[i + 2], skinAt = new Uint8Array(W * H), arm = new Uint8Array(W * H);
      for (let k = 0; k < W * H; k++) { if (off(A.d, B.d, k * 4)) skinAt[k] = 1; if (off(A.d, C.d, k * 4)) arm[k] = 1; }
      const mid = (a) => { a.sort((x, y) => x - y); return a.length ? +a[a.length >> 1].toFixed(1) : 0; }, R = Math.round(W * 0.03), out = {};
      for (const [side, x0, x1] of [['left', 0, W >> 1], ['right', W >> 1, W]]) { const s = [], n = [], rgb = [[], [], []]; for (let y = R; y < H - R; y += 2) for (let x = Math.max(R, x0); x < Math.min(W - R, x1); x += 2) { const k = y * W + x; if (skinAt[k]) { if (skinAt[k - 3] && skinAt[k + 3] && skinAt[k - 3 * W] && skinAt[k + 3 * W]) { s.push(lum(k * 4)); for (const c of [0, 1, 2]) rgb[c].push(A.d[k * 4 + c]); } } else if (!arm[k] && (skinAt[k - R] || skinAt[k + R] || skinAt[k - R * W] || skinAt[k + R * W])) n.push(lum(k * 4)); }
        out[side] = { skin: mid(s), beside: mid(n), rgb: rgb.map(mid), px: s.length }; }
      // (each side: the skin's points that show, nothing nearer in their little square of the picture, sorted by where they lie along the hand and the forearm)
      const oneArm = () => {
        const geo = skin.geometry, P = geo.attributes.position, V3 = g.camera.position.constructor, q = new V3(), r = new V3(), cam = g.camera, near = new Map(), pts = [], used = new Set();
        cam.updateMatrixWorld(); g.car.arms.group.updateMatrixWorld(true); for (let k = 0; k < geo.drawRange.count; k++) used.add(geo.index.array[k]);
        const eye = new V3().setFromMatrixPosition(cam.matrixWorld), md = (a) => { a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; }, out = {};
        for (const i of used) {
          q.fromBufferAttribute(P, i); skin.applyBoneTransform(i, q); const at = q.clone(); q.applyMatrix4(skin.matrixWorld); const d = q.distanceTo(eye); r.copy(q).project(cam);
          const x = Math.round((r.x + 1) / 2 * W), y = Math.round((1 - r.y) / 2 * H); if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue;
          const key = `${x >> 3},${y >> 3}`; if (d < (near.get(key) ?? 9)) near.set(key, d); pts.push([at, d, (y * W + x) * 4, key]);
        }
        for (const [s, name] of [[0, 'right'], [3, 'left']]) {
          const [knuckles, wrist, elbow] = g.car.arms.sunPoints.slice(s, s + 3), fore = elbow.clone().sub(wrist).normalize(), back = wrist.clone().sub(knuckles), hl = back.length(), H1 = [], F1 = [], F0 = []; back.normalize();
          for (const [p, d, i, key] of pts) {
            if (d > near.get(key) + 0.012 || p.distanceTo(wrist) > 0.3 || Math.abs(p.x - wrist.x) > 0.25) continue;
            const t = p.clone().sub(wrist).dot(fore), u = p.clone().sub(knuckles).dot(back) / hl;
            if (t > 0.05 && t < 0.13) F1.push(lum(i)); else if (t > 0.012 && t <= 0.05) F0.push(lum(i)); else if (t < 0 && u > 0.2 && u < 0.85) H1.push(lum(i));
          }
          const F = F1.length < 12 ? [...F1, ...F0] : F1; out[name] = { ratio: +(md(H1) / Math.max(md(F), 0.1)).toFixed(2), n: [H1.length, F.length] };
        }
        return out;
      };
      const u = skin.material.userData; return { arm: bare ? oneArm() : null, ...out, bare: !!u.bareSkin, hex: skin.material.color.getHexString(), png: A.s.toDataURL('image/jpeg', 0.92) };
    }, [w, car, F.has(w), BARE.includes(w)]);
    if (!n) continue;
    if (OUT) writeFileSync(join(OUT, `${w}-${car}-${time}-${quality}.jpg`), Buffer.from(r.png.split(',')[1], 'base64'));
    if (w === 'mateo-reyes') jordy[car] = r;
    const J = jordy[car], why = [];
    if (!say && !['mateo-reyes', 'kate-morgan', 'danny-tran'].includes(w)) for (const s of ['left', 'right']) { const h = r[s]; if (h.px < 500) why.push(`${s}: no skin found`); if (h.skin < 24) why.push(`${s} ${h.skin} is under 24`); if (car !== 'halo' && h.skin < 1.3 * h.beside) why.push(`${s} ${h.skin} against ${h.beside} beside it`); if (J && h.skin >= J[s].skin) why.push(`${s} ${h.skin}, as pale as Jordy's ${J[s].skin}`); }
    if (r.arm && !say) for (const s of ['left', 'right']) { const h = r.arm[s]; if (Math.min(...h.n) < 12) why.push(`${s}: no bare arm found`); else if (h.ratio < ONE_ARM) why.push(`${s} hand ${h.ratio} of its forearm`); }
    bad += why.length; const t = (h) => `${h.skin} (${h.rgb.map(Math.round).join(',')}) beside ${h.beside}`;
    console.log(`${why.length ? 'FAIL' : 'ok  '} ${quality} ${time} ${w} ${car}: left ${t(r.left)}, right ${t(r.right)}${r.arm ? `; hand to forearm ${r.arm.left.ratio}, ${r.arm.right.ratio}` : ''}${why.length ? '  <- ' + why.join('; ') : ''}`);
  }
  await cx.close();
}
await b.close(); console.log(bad ? `FAIL night-hands: ${bad}` : 'PASS night-hands'); process.exit(bad ? 1 : 0);
