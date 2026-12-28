// The SWAT wall's lit board on every slope a wall may stand on, and steeper. The board is a sprite and hangs on a panel of the wall's own
// model: wherever the panel comes nearer to you than the board, the sign is blank (it was, from 40 m on, on any climb over 1.5 %). The
// game's own wall, sprites and shaders, drawn small in a browser without the rest of the game, both models, from the chase camera, the
// hood, the seat (with the mirror: the low sign) and looking back at it, 300 m to 5 m off, on climbs and descents up to 8 %:
//   1. nothing of the wall hides any of the board from the way you come;  2. nor does its panel from behind;
//   3. the panel lies behind all of the board (Retro inks the edges of what flies behind it across its letters where it does not).
//   node tests/swat-board.mjs [--src=<another tree, to see it fail>] [--out=<dir for one picture>]
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3), root = path.resolve(opt('src', fileURLToPath(new URL('..', import.meta.url)))), out = opt('out', '');
const js = (await build({ stdin: { resolveDir: root, loader: 'ts', contents: `import * as THREE from 'three'; import { SwatShow } from './src/game/pursuit/show/swat'; import { GroundFx, BOARD } from './src/game/pursuit/show/groundFx'; import { SwatWall } from './src/game/pursuit/Wall'; import { ORIGIN } from './src/game/world/Path';
Object.assign(window, { G: { THREE, SwatShow, GroundFx, BOARD, SwatWall, ORIGIN } });` }, define: { 'import.meta.env': '{}' }, bundle: true, write: false, format: 'iife', logLevel: 'error', loader: { '.json': 'json', '.mp3': 'empty', '.png': 'empty', '.jpg': 'empty', '.css': 'empty' } })).outputFiles[0].text;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], executablePath: '/opt/pw-browsers/chromium' }), page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
await page.setContent('<body style="margin:0"></body>'); await page.addScriptTag({ content: js });
const r = await page.evaluate((picture) => {
  const { THREE, SwatShow, GroundFx, BOARD, SwatWall, ORIGIN } = window.G, W = 196, H = 368, H0 = 0.63, CS = Math.cos(H0), SN = Math.sin(H0);
  const R = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); R.setSize(W, H); document.body.append(R.domElement); R.setClearColor(0x208040); const gl = R.getContext(), px = () => { const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0x808080, 2)); const cam = new THREE.PerspectiveCamera(60, W / H, 0.05, 2000);
  const fx = new GroundFx(520, 120); fx.u.uH.value = 739; const add = fx.add.bind(fx); let onBoard = true; fx.add = (k, ...a) => { if (k === BOARD && onBoard) add(k, ...a); }; scene.add(fx.mesh);
  const show = new SwatShow((g, m, n, name) => { const x = new THREE.InstancedMesh(g, m, n); x.frustumCulled = false; x.name = name; scene.add(x); return x; }, fx.u), mat = show.mesh.material;
  const stub = { fx, beat: () => 0.6, beacon() {}, flare() {} }, X = new SwatWall(), res = {}, pics = [];
  // the panel alone: the triangles of the last of what turns or grows
  const panelOf = new Map(), panel = (g) => { let p = panelOf.get(g); if (p) return p; const c = g.getAttribute('color'), I = g.index.array, fig = (i) => Math.floor(Math.round(c.array[i * 4 + 3]) / 9); let top = 0; for (const i of I) top = Math.max(top, fig(i)); p = g.clone(); for (const n of ['aLook', 'aGlow', 'aHit']) p.setAttribute(n, g.getAttribute(n)); p.setIndex([...I].filter((i) => fig(i) === top)); panelOf.set(g, p); return p; };
  for (const grade of [-0.08, -0.056, -0.03, -0.015, 0, 0.012, 0.015, 0.022, 0.03, 0.056, 0.08]) {
    const road = { label: 'x', main: true, id: 1, lanes: 5, end: 1e5, wallL: -12, paveL: -11.3, edgeL: -7, at: (s, d, o) => { o.x = ORIGIN.x + SN * s - CS * d; o.y = grade * s; o.z = ORIGIN.z + CS * s + SN * d; o.h = H0; return o; } };
    const S0 = 1000, w = X.put(X.list[0], road, S0, 0, 400), o = {}; w.called = w.seen = true; w.lit = 0;
    for (const retro of [true, false]) for (const [view, back, eye, hi, list] of [['chase', false, -6.5, 2.4, [300, 160, 90, 60, 40, 23, 12, 7, 2.3]], ['hood', false, 0.4, 1.15, [300, 90, 60, 40, 23, 12, 7, 2.3]], ['seat', false, -0.2, 1.1, [300, 160, 90, 60, 23]], ['back', true, 3, 2.2, [24, 30, 40, 55, 65]]]) {
      const key = `${view} ${retro ? 'plain' : 'fine'}`, q = (res[key] ??= { n: 0, board: 0, hid: 0, bare: 0, low: 0, blank: [] });
      for (const m of list) {
        // your car m before its front (looking back: past it), and the camera on it
        const s = S0 + (back ? m : -m), v = { path: road, s, v: 78, d: -5, x: 0, y: 0, z: 0, len: 4.5, psi: H0, altitude: 0 }; road.at(s, v.d, o); v.x = o.x; v.y = o.y; v.z = o.z; if (view === 'seat') fx.u.uRoof.value.set(-0.45, 0.45, 0.34); else fx.u.uRoof.value.set(0, 0, 9);
        road.at(s + eye, v.d, o); cam.position.set(o.x - ORIGIN.x, o.y + hi, o.z - ORIGIN.z); road.at(S0 + 2, m < 30 && !back ? -9 : back ? -8 : v.d, o); const up = back ? 4.5 : m < 9 ? 5 : m < 30 ? 4 : view === 'seat' ? hi : 2.5; cam.up.set(0, 1, 0); cam.lookAt(o.x - ORIGIN.x, o.y + up, o.z - ORIGIN.z); cam.updateMatrixWorld();
        const c = { dt: 1 / 30, time: 3, day: 1, retro, low: false, still: false, height: 739 };
        const shot = (board, all) => { onBoard = board; fx.begin(); show.frame(X, v, c, stub, 0, 100); fx.end(); const M = show.mesh; M.count = show.n; M.visible = true; M.instanceMatrix.needsUpdate = true; const g = M.geometry; if (!all) M.geometry = panel(g); R.render(scene, cam); M.geometry = g; return px(); };
        // is it there; is any of it hidden; does the panel lie behind all of it
        const all = !back, A = shot(true, all); fx.mesh.material.depthTest = false; const B = shot(true, all); fx.mesh.material.depthTest = true; const C = shot(false, all), P = shot(false, false), far = (a, b, i) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6;
        let n = 0, hid = 0, bare = 0; for (let i = 0; i < A.length; i += 4) if (far(B, C, i)) { n++; if (far(A, B, i)) hid++; if (P[i + 1] > P[i] + 60) bare++; }
        q.n++; q.board += n; q.hid += hid; q.bare += bare; if (n < 20) q.low++; if (hid > n * 0.02 || (bare > n * 0.05 && n > 300)) q.blank.push(`${(grade * 100).toFixed(1)} % ${m} m: ${Math.round((100 * hid) / Math.max(1, n))} % hidden, ${Math.round((100 * bare) / Math.max(1, n))} % bare`);
        if (picture && (grade === 0.056 || grade === -0.056) && m <= 60) { shot(true, true); pics.push([`${key} ${grade * 100} ${m}`, R.domElement.toDataURL('image/png')]); }
      }
    }
  }
  if (!picture) return { res };
  const cv = document.createElement('canvas'), k = 14; cv.width = W * k; cv.height = (H + 14) * Math.ceil(pics.length / k); const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.font = '11px sans-serif';
  return Promise.all(pics.map(([t, u], i) => new Promise((f) => { const im = new Image(); im.onload = () => { x.drawImage(im, (i % k) * W, Math.floor(i / k) * (H + 14)); x.fillText(t, (i % k) * W + 2, Math.floor(i / k) * (H + 14) + H + 11); f(); }; im.src = u; }))).then(() => ({ res, sheet: cv.toDataURL('image/jpeg', 0.8) }));
}, !!out);
await browser.close(); let bad = errors.length; for (const e of errors) console.log('  ERROR', e);
for (const [k, q] of Object.entries(r.res)) {
  const ok = !q.blank.length && q.low === 0; if (!ok) bad++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${k}: ${q.n} pictures, ${q.board} board pixels, ${q.hid} hidden, ${q.bare} without its panel behind${q.low ? `, ${q.low} pictures with no board in them` : ''}${q.blank.length ? `; ${q.blank.length} blank or bare: ${q.blank.slice(0, 40).join('; ')}` : ''}`);
}
if (out) writeFileSync(path.join(out, 'swat-board.jpg'), Buffer.from(r.sheet.split(',')[1], 'base64'));
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
