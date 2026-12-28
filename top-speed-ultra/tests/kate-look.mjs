// Kate's look (owner, 2026-12-21: "straight blond hair and wearing a gym set", "Bigger lips too"; the brief's "Kate" section).
// Checks, on the figure and the arms as the game builds them (the on-foot dev server's modules in a browser):
//   1. the hair: style 'long', warm blonde with darker roots; it reaches past the shoulders in front and behind, falls
//      straight (no strand strays sideways from its line), clears the face, and hangs on the chest's bone at its ends
//   2. the hair stays outside the torso with her head turned and bowed
//   3. the gym set: top and leggings one colour, high waist, a stripe, white trainers with a coloured sole, a fitness band
//   4. the driving arms are bare, with the band; two draw calls or fewer beyond the skin's
//   5. every face row has the fuller lips: far more lip colour than the thin line, open lips with teeth when talking
//   7. her brows are a warm mid brown in every row and her eyes and lashes stay black (owner, 2026-12-22). With
//      --before=<the old decal.webp>, also: every other character's face is pixel for pixel what it is with that decal
//   6. phone budget at each level; the portrait is not the old one; the wardrobe still dresses her
// Run: node tests/kate-look.mjs   (PORT=5795)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'tests', 'out', 'kate-look'); mkdirSync(OUT, { recursive: true });
const CAST_BUDGET = { 0: { tris: 90000, calls: 24 }, 1: { tris: 14000, calls: 2 }, 2: { tris: 2500, calls: 1 } };
const OLD_PORTRAIT_MD5 = 'd67e6041ad9992b3cc339c9d4c9027e4';   // (the ponytail and the light-blue overshirt)
const PORT = process.env.PORT ?? '5795';
let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}  ${note}`); };

const server = spawn(path.join(ROOT, 'node_modules', '.bin', 'vite'), ['--config', 'src/onfoot/vite.config.ts', '--port', PORT, '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 120000); server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); res(); } }); });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(900000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/test-cast.html?who=kate-morgan&lod=0&quality=high`);
  await page.waitForFunction(() => window.__cast?.ready || window.__cast?.error, null, { timeout: 900000 });
  const err = await page.evaluate(() => window.__cast.error); if (err) throw new Error(err);
  // (each character's column of the atlas, every expression, as one hash; the atlas is bytes since 2026-12-27: here on a canvas)
  const hashes = (p) => p.evaluate(() => { window.__sheet = (t) => { const { data, width, height } = t.image, c = document.createElement('canvas'); c.width = width; c.height = height; c.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0); return c; }; window.__faces = async () => {
    const { faceAtlas, facesReady, FACE_IDS, CELL } = await import('/blocky/faces.ts'); await facesReady();
    const g = window.__sheet(faceAtlas(null)).getContext('2d'), o = {};
    for (const [i, id] of FACE_IDS.entries()) o[id] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', g.getImageData(i * CELL, 0, CELL, CELL * 5).data))].slice(0, 6).map((v) => v.toString(16).padStart(2, '0')).join('');
    return o;
  }; });
  await hashes(page);
  const R = await page.evaluate(async (root) => {
    const THREE = await import('/@id/three').catch(() => import(`/@fs${root}/node_modules/three/build/three.module.js`));
    const { buildFigure, layout } = await import('/blocky/figure.ts');
    const { MeshBuild } = await import('/blocky/geo.ts');
    const { longHair } = await import('/blocky/long-hair.ts');
    const { LOOKS } = await import('/blocky/spec.ts');
    const { B } = await import('/people/body.ts');
    const { faceAtlas, FACE_IDS, CELL } = await import('/blocky/faces.ts');
    const { fitted } = await import(`/@fs${root}/src/ultra/wardrobe/fit.ts`);
    const { buildPerson } = await import('/people/index.ts');
    const { castPerson } = await import('/cast.ts');
    const { buildBlockyArms, armLookOf } = await import('/blocky/arms.ts');
    const { characterLook } = await import(`/@fs${root}/src/game/drivers.ts`);
    const L = LOOKS['kate-morgan'], y = layout(L), out = { look: JSON.parse(JSON.stringify(L)), lods: [] };
    // the hair alone, as figure.ts asks for it (its call recorded)
    for (const lod of [0, 1, 2]) {
      let from = -1, to = -1; const f = MeshBuild.prototype.sheet, calls = [];
      MeshBuild.prototype.sheet = function (bone, cols, o) { const a = this.verts; const r = f.apply(this, arguments); if (o?.bone2 !== undefined) { if (from < 0) from = a; to = this.verts; calls.push(cols.map((c) => c.map((q) => [...q.p]))); } return r; };
      const mb = buildFigure(L, y, lod, null); MeshBuild.prototype.sheet = f;
      const g = mb.build(), P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
      let front = 9, back = 9, face = 0, stray = 0;
      for (let v = from; v < to; v++) {
        const x = P.getX(v), yy = P.getY(v), z = P.getZ(v);
        if (z > 0) front = Math.min(front, yy); else back = Math.min(back, yy);
        // (the face: the middle 72% of its width, from the chin to above the brows)
        if (z > y.D / 2 - 0.01 && Math.abs(x) < y.W * 0.36 && yy > y.headBase + 0.01 && yy < y.headBase + y.Hh * 0.78) face++;
      }
      // straightness: below the head's widest, how far any strand's points stray sideways from the line of its two ends
      for (const cols of calls) for (const c of cols) { const s = c.filter((p) => p[1] < y.headBase + y.Hh * 0.6); if (s.length < 3) continue; const a = s[0], b = s[s.length - 1]; if (Math.abs(a[1] - b[1]) < 0.15) continue; for (const p of s) { const t = (a[1] - p[1]) / (a[1] - b[1]); if (t >= 0 && t <= 1) stray = Math.max(stray, Math.abs(p[0] - (a[0] + (b[0] - a[0]) * t))); } }
      // with the head turned or bowed about the neck, the hair below the shoulders against the torso's box
      const w = (v, bone) => { let s = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(v, k) === bone) s += SW.getComponent(v, k); return s; };
      let tipChest = 1, cut = -9; const piv = new THREE.Vector3(0, y.headBase, 0);
      for (let v = from; v < to; v++) if (P.getY(v) < y.shoulderTop - 0.12 * y.H) tipChest = Math.min(tipChest, w(v, B.chest));
      for (const e of [[0, 0.8, 0], [0, -0.8, 0], [0.42, 0, 0], [-0.35, 0, 0]]) {
        const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...e));
        for (let v = from; v < to; v++) {
          const p = new THREE.Vector3().fromBufferAttribute(P, v), q = p.clone().sub(piv).applyMatrix4(m).add(piv), h = w(v, B.head), r = q.multiplyScalar(h).addScaledVector(p, 1 - h);
          // (the hair that hangs below the shoulders: how deep inside the chest's front or back, away from its sides and top edge; what is
          // beside the chin goes where the chin goes, and a chin bowed 24 degrees is itself below the shoulders)
          if (p.y < y.shoulderTop && r.y < y.shoulderTop - 0.03 && Math.abs(r.x) < y.tw / 2 - 0.02) cut = Math.max(cut, y.td / 2 - Math.abs(r.z));
        }
      }
      const p = buildPerson({ ...castPerson('kate-morgan'), quality: 'phone', lod }), st = p.stats(); p.dispose();
      out.lods.push({ lod, tris: st.tris, calls: st.calls, front, back, face, stray, tipChest, cut, hair: to - from });
    }
    out.y = { shoulder: y.shoulderTop, H: y.H, D: y.D };
    // the driving arms
    const look = armLookOf('kate-morgan', characterLook('closer', 'kate-morgan', 'f', 1).look), A = buildBlockyArms({ look, quality: 'high', roundTach: true });
    let cloth = 0; const names = []; A.group.traverse((o) => { if (o.isMesh) { names.push(o.name); if (o.name === 'sleeves') cloth = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
    out.arms = { sleeve: look.sleeve.kind, band: !!look.fitBand, names, cloth };
    // the wardrobe: a jacket over the leggings, trousers under the top, both
    out.fits = [{ top: 'aurora_shift_set' }, { bottom: 'nightfall_tailoring' }, { top: 'silverline_racing', bottom: 'silverline_racing' }].map((slots) => { const l = fitted(L, { slots, fits: slots.top === 'aurora_shift_set' ? { top: 'classic' } : {} }); return { changed: l !== L, top: l.top.kind, outer: l.outer?.kind ?? null, bottom: l.bottom.kind, tris: buildFigure(l, layout(l), 1, null).idx.length / 3 }; });
    // the face rows, from the atlas the game draws with
    const c = window.__sheet(faceAtlas(null)), g = c.getContext('2d'), col = FACE_IDS.indexOf('kate-morgan'), sk = [16, 8, 0].map((k) => (L.skin >> k) & 255);
    out.rows = [0, 1, 2, 3, 4].map((row) => {
      const d = g.getImageData(col * CELL, row * CELL, CELL, CELL).data; let rose = 0, dark = 0, teeth = 0, black = 0, x0 = 999, x1 = 0, y0 = 999, y1 = 0;
      for (let yy = Math.round(CELL * 0.655); yy < CELL * 0.84; yy++) for (let x = Math.round(CELL * 0.33); x < CELL * 0.67; x++) {
        const i = (yy * CELL + x) * 4, [r, gg, b] = [d[i], d[i + 1], d[i + 2]];
        if (r > 165 && gg < 135 && b > gg - 8) { rose++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
        else if (r < 130 && r - gg > 35) dark++; else if (Math.min(r, gg, b) > 225) teeth++; else if (Math.max(r, gg, b) < 55) black++;
      }
      return { rose, dark, teeth, black, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    });
    // her brows (their band, clear of the lashes) and the eyes under them
    out.brows = [0, 1, 2, 3, 4].map((row) => {
      const d = g.getImageData(col * CELL, row * CELL, CELL, CELL).data, sum = [0, 0, 0]; let brown = 0, black = 0, eyes = 0;
      for (let yy = Math.round(CELL * 0.26); yy < CELL * 0.6; yy++) for (let x = Math.round(CELL * 0.08); x < CELL * 0.92; x++) {
        const i = (yy * CELL + x) * 4, [r, gg, b] = [d[i], d[i + 1], d[i + 2]], ink = Math.max(r, gg, b) < 60;
        if (yy >= CELL * 0.385) { if (ink) eyes++; } else if (ink) black++; else if (r < 150 && r > gg * 1.25 && gg > b * 1.2) { brown++; sum[0] += r; sum[1] += gg; sum[2] += b; }
      }
      return { brown, black, eyes, mean: sum.map((v) => Math.round(v / Math.max(1, brown))) };
    });
    const z = document.createElement('canvas'); z.width = CELL * 5 * 2; z.height = CELL * 2; const zg = z.getContext('2d'); for (let r = 0; r < 5; r++) zg.drawImage(c, col * CELL, r * CELL, CELL, CELL, r * CELL * 2, 0, CELL * 2, CELL * 2);
    out.faces = await window.__faces();
    out.png = z.toDataURL('image/png');
    return out;
  }, ROOT);
  writeFileSync(path.join(OUT, 'face-rows.png'), Buffer.from(R.png.split(',')[1], 'base64')); delete R.png;
  writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(R, null, 1));
  const L = R.look, mm = (v) => `${Math.round(v * 1000)} mm`, rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255], lum = (h) => { const [r, g, b] = rgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  check('warm blonde, darker roots, lighter ends', L.hair.style === 'long' && rgb(L.hair.color)[0] > rgb(L.hair.color)[2] * 1.8 && lum(L.hair.root) < lum(L.hair.color) * 0.8 && lum(L.hair.tip) > lum(L.hair.color), `#${L.hair.color.toString(16)}`);
  for (const l of R.lods) {
    check(`LOD ${l.lod}: past the shoulders, front and back`, R.y.shoulder - l.front > 0.12 && R.y.shoulder - l.back > 0.2, `${mm(R.y.shoulder - l.front)} and ${mm(R.y.shoulder - l.back)} below the shoulders`);
    check(`LOD ${l.lod}: straight, off the face`, l.stray < 0.03 && l.face === 0, `strands within ${mm(l.stray)} of a straight line; ${l.face} points over the face`);
    check(`LOD ${l.lod}: rests on the body when the head turns or bows`, l.tipChest > 0.99 && l.cut < 0.004, `ends ${l.tipChest.toFixed(2)} on the chest; never nearer than ${mm(-l.cut)} outside it`);
    check(`LOD ${l.lod}: within the phone budget`, l.tris <= CAST_BUDGET[l.lod].tris && l.calls <= CAST_BUDGET[l.lod].calls, `${l.tris} triangles, ${l.calls} draw call(s)`);
  }
  check('a matching gym set', L.top.kind === 'sport' && L.bottom.kind === 'leggings' && L.top.color === L.bottom.color && L.outer === null && L.bottom.stripe != null && lum(L.shoes.color) > 235 && L.shoes.sole === L.top.color && !!L.acc.fitBand, `#${L.top.color.toString(16)}`);
  check('bare driving arms with the band', R.arms.sleeve === 'none' && R.arms.band && R.arms.cloth > 0 && R.arms.cloth < 3000 && R.arms.names.length <= 2, `${R.arms.names.join(', ')}; the band ${R.arms.cloth} triangles (3,000 at most)`);
  check('the wardrobe dresses her', R.fits.every((f) => f.changed && f.tris < 14000) && R.fits[0].outer === 'coat' && R.fits[0].bottom === 'leggings' && R.fits[1].top === 'sport' && R.fits[1].bottom === 'trousers', JSON.stringify(R.fits.map((f) => [f.top, f.outer, f.bottom])));
  R.rows.forEach((r, i) => { const open = i === 2 || i === 4; check(`face row ${['drawn', 'blink', 'talk', 'hearts', 'hearts talking'][i]}: full lips`, r.rose > 550 && r.dark > 40 && r.black < 12 && r.w > r.h * 1.4 && r.h >= 16 && (open ? r.teeth > 30 : r.teeth < 20), JSON.stringify(r)); });
  R.brows.forEach((r, i) => { const [a, b, c] = r.mean; check(`face row ${['drawn', 'blink', 'talk', 'hearts', 'hearts talking'][i]}: brown brows, black eyes`, r.brown > 1200 && r.black < 25 && a > 105 && a < 150 && a > b * 1.4 && b > c * 1.3 && (i === 0 || i === 2 ? r.eyes > 1500 : true), JSON.stringify(r)); });
  const before = process.argv.find((a) => a.startsWith('--before='))?.slice(9);
  if (before) {
    const old = await browser.newPage(); old.setDefaultTimeout(900000); let served = 0;
    await old.route(/decals\/kate-morgan\.webp/, (r) => { if (r.request().resourceType() === 'script') return r.continue(); served++; return r.fulfill({ body: readFileSync(before), contentType: 'image/webp' }); });
    await old.goto(`http://127.0.0.1:${PORT}/test-cast.html?who=kate-morgan&lod=0&quality=high`);
    await old.waitForFunction(() => window.__cast?.ready, null, { timeout: 900000 }); await hashes(old);
    const was = await old.evaluate(() => window.__faces()), diff = Object.keys(was).filter((k) => was[k] !== R.faces[k]);
    check('only her face changed', served > 0 && diff.join() === 'kate-morgan', `changed: ${diff.join(', ')}; the same: ${Object.keys(was).filter((k) => !diff.includes(k)).map((k) => `${k} ${was[k]}`).join(', ')}`);
    await old.close();
  }
  const md5 = createHash('md5').update(readFileSync(path.join(ROOT, 'src/ui/assets/cast/kate-morgan.webp'))).digest('hex');
  check('a new portrait', md5 !== OLD_PORTRAIT_MD5, md5);
  check('no page errors', errors.length === 0, errors.join(' | '));
} finally { await browser.close(); try { process.kill(-server.pid); } catch { server.kill(); } }
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
