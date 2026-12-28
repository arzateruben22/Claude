// Kate's look (rewritten 2026-12-28 with the owner's yes, for the look that replaced the straight hair and gym set of 2026-12-21: the owner's
// pictures owner-refs/images/cast-targets-2026-12-28/04-Kate-*.png, brief owner-refs/briefs/cast-closer-2026-12-28.md).
// It reads the figure and the arms as the game builds them: what is seen from the front or behind is asked of the mesh itself (a ray to
// her surface, the paint and the shade at that point), not of any setting. Checks:
//   1. the hair: warm sandy blonde with darker and lighter strands; a low, wavy ponytail, tied behind, past the shoulders behind and
//      nowhere in front; a loose strand down each side of the face; nothing over the face
//   2. the ponytail stays outside the torso with her head turned and bowed
//   3. the clothes: navy and white stripes front and back, a boat neck, sleeves pushed up under the elbow, white shorts, bare legs, tan
//      deck shoes with a pale sole, a thin brown bracelet on her left wrist only
//   4. the driving arms: the same striped sleeve and brown band; two draw calls or fewer, no more triangles than Chad's by a tenth
//   5. the face: every expression the game shows; full lips, closed at rest, open with teeth when talking; brown brows, black lashes,
//      blue-grey eyes; freckles over the nose and cheeks and hardly any on the chin
//   6. phone budget at each level, and never more triangles than Luna; every outfit goes on this figure, a piece at a time too
//   7. she loads alone: building her asks for no face sheet and nobody else's picture, and she wears only her own page. With --before=<the old decal.webp>, also: every
//      other character's face is pixel for pixel what it is with that decal
//   8. the portrait is neither of the old ones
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
const OLD_PORTRAITS = ['d67e6041ad9992b3cc339c9d4c9027e4', '6b413fb94364e526279dd29ba815f0e2'];   // (the light-blue overshirt; the straight hair and gym set)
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
    const { faceAtlas, facesReady, FACE_IDS, CELL } = await import('/blocky/faces.ts'), { atlasSpecs } = await import('/blocky/person.ts'); faceAtlas(atlasSpecs()); await facesReady();   // (hers is not on it, so nothing here has asked for it yet)
    const g = window.__sheet(faceAtlas(null)).getContext('2d'), o = {};
    for (const [i, id] of FACE_IDS.entries()) o[id] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', g.getImageData(i * CELL, 0, CELL, CELL * 5).data))].slice(0, 6).map((v) => v.toString(16).padStart(2, '0')).join('');
    return o;
  }; });
  await hashes(page);
  const faces = await page.evaluate(() => window.__faces());

  // ---- she loads alone: a page with nothing on it, her figure and no other
  const alone = await browser.newPage(); alone.setDefaultTimeout(900000); alone.on('pageerror', (e) => errors.push(String(e)));
  const pictures = []; alone.on('request', (r) => { if (r.resourceType() === 'image' || (r.resourceType() !== 'script' && /\.(webp|png|jpe?g|glb)(\?|$)/.test(r.url()))) pictures.push(r.url()); });
  await alone.goto(`http://127.0.0.1:${PORT}/cast.ts`);
  const R = await alone.evaluate(async (root) => {
    const THREE = await import('/@id/three').catch(() => import(`/@fs${root}/node_modules/three/build/three.module.js`));
    const { buildPerson } = await import('/people/index.ts'), { castPerson } = await import('/cast.ts');
    const first = buildPerson({ ...castPerson('kate-morgan'), quality: 'phone', lod: 0 }), out = { lods: [] };
    const { kateReady, CELLS, PAGE } = await import('/blocky/kate-paint.ts'), { FIT, PX } = await import('/blocky/kate.ts'); await kateReady();
    const mesh = (p) => { let m = null; p.group.traverse((o) => { if (o.isSkinnedMesh && o.visible && o.parent.visible) m = o; }); return m; };
    out.maps = []; first.group.traverse((o) => { if (o.isMesh) for (const v of Object.values(o.material)) if (v?.isTexture) out.maps.push(v.name); }); out.figure = first.group.userData.blocky;
    const SH = 1.408, chin = FIT.chinY, W = 0.09;   // (her shoulders; the chin; half her head's width, as the old look's check had it)
    const img = mesh(first).material.map.image, lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
    const texel = (u, v) => { const x = Math.min(PAGE.w - 1, Math.max(0, Math.floor(u * PAGE.w))), y = Math.min(PAGE.h - 1, Math.max(0, Math.floor(v * PAGE.h))), i = (y * PAGE.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
    const lumOf = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    /** what is seen at (x, y) from in front (1) or behind (-1): the surface's own colour there, no light on it; `name`: what it is by its colour */
    const kind = ([r, g, b]) => (b > r + 8 && r < 125 ? 'navy' : Math.min(r, g, b) > 165 && r - b < 45 ? 'white' : Math.min(r, g, b) > 150 && lumOf(r, g, b) > 180 && g > r * 0.8 ? 'cream' : r > 165 && r - b > 70 && g < r * 0.69 ? 'skin' : r > 60 && r < 135 && r > g * 1.5 && r > b * 1.9 ? 'leather' : r > 140 && r > b * 1.25 && g >= r * 0.69 ? 'tan' : 'other');
    const eyeOn = (p) => { const g = mesh(p).geometry, m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), C = g.attributes.color, UV = g.attributes.uv, P = g.attributes.position, bc = new THREE.Vector3(), t = [0, 1, 2].map(() => new THREE.Vector3());
      return (x, y, way = 1) => { ray.set(new THREE.Vector3(x, y, 2 * way), new THREE.Vector3(0, 0, -way)); const h = ray.intersectObject(m)[0]; if (!h) return null; const f = [h.face.a, h.face.b, h.face.c]; f.forEach((v, i) => t[i].fromBufferAttribute(P, v)); THREE.Triangle.getBarycoord(h.point, ...t, bc);
        const k = [bc.x, bc.y, bc.z], sum = (fn) => f.reduce((s, v, i) => s + fn(v) * k[i], 0), c = texel(sum((v) => UV.getX(v)), sum((v) => UV.getY(v))).map((q, d) => srgb(sum((v) => C.getComponent(v, d)) * lin(q))); return { c, z: h.point.z, kind: kind(c) }; }; };

    // ---- the hair, level by level (the points with a strand's run; the ponytail's are on its own bones)
    const luna = [0, 1, 2].map((lod) => { const p = buildPerson({ ...castPerson('luna'), quality: 'phone', lod }), n = p.stats().tris; p.dispose(); return n; });
    for (const lod of [0, 1, 2]) {
      const p = buildPerson({ ...castPerson('kate-morgan'), quality: 'phone', lod }), st = p.stats(), m = mesh(p), g = m.geometry, P = g.attributes.position, S = g.attributes.aStrand, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, C = g.attributes.color, UV = g.attributes.uv;
      const tb = m.skeleton.bones.flatMap((b, i) => (/^tail/.test(b.name) ? [i] : [])), hair = [], tail = [], cols = [];
      for (let v = 0; v < P.count; v++) { if (Math.hypot(S.getX(v), S.getY(v), S.getZ(v)) < 0.1) continue; hair.push(v); let w = 0; for (let k = 0; k < 4; k++) if (tb.includes(SI.getComponent(v, k))) w += SW.getComponent(v, k); if (w > 0.02) tail.push(v); cols.push([0, 1, 2].map((d) => C.getComponent(v, d) * lin(texel(UV.getX(v), UV.getY(v))[d]))); }
      let front = 9, back = 9, face = 0, left = 9, right = 9, tie = -9, tieZ = -9;
      for (const v of hair) { const x = P.getX(v), y = P.getY(v), z = P.getZ(v); if (z > 0) front = Math.min(front, y); else back = Math.min(back, y);
        // (the face: the middle 72% of its width, from the chin to over the eyes; her fringe is swept over the outer end of a brow, as in the picture)
        if (z > 0.03 && Math.abs(x) < W * 0.72 && y > chin && y < chin + 80 * PX) face++;
        if (z > 0.02 && y < chin + 27 * PX) { if (x > W * 0.6) left = Math.min(left, y); if (x < -W * 0.6) right = Math.min(right, y); } }
      for (const v of tail) { tie = Math.max(tie, P.getY(v)); tieZ = Math.max(tieZ, P.getZ(v)); }
      // how wavy: which way the strands lean as they go down the ponytail, less what a straight one that opens and gathers would (a plane through
      // the leans by height and side): what is left is their swaying, as a slope
      let wave = 0; { const N = 6, A = Array.from({ length: N }, () => new Array(N + 1).fill(0)), pts = tail.filter((v) => P.getY(v) < tie - 0.06 && Math.abs(S.getY(v)) > 0.3).map((v) => { const x = (P.getX(v) + 0.05) * 20, y = (P.getY(v) - 1.35) * 10; return [[1, x, y, x * y, y * y, x * y * y], S.getX(v) / Math.abs(S.getY(v)) * -Math.sign(S.getY(v))]; });
        for (const [f, t] of pts) for (let i = 0; i < N; i++) { for (let j = 0; j < N; j++) A[i][j] += f[i] * f[j]; A[i][N] += f[i] * t; }
        for (let i = 0; i < N; i++) { const d = A[i][i] || 1e-9; for (let j = i; j <= N; j++) A[i][j] /= d; for (let k = 0; k < N; k++) if (k !== i) { const e = A[k][i]; for (let j = i; j <= N; j++) A[k][j] -= e * A[i][j]; } }
        wave = Math.sqrt(pts.reduce((q, [f, t]) => q + (t - f.reduce((r, v, i) => r + v * A[i][N], 0)) ** 2, 0) / Math.max(1, pts.length)); }
      cols.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); const mean = (a) => [0, 1, 2].map((d) => srgb(a.reduce((s, c) => s + c[d], 0) / a.length)), n = cols.length;
      // the head turned and bowed as the old look was (46 degrees each way, 24 down, 20 back), three seconds each, the ponytail hanging as the game hangs it
      const head = m.skeleton.bones.find((b) => b.children.some((c) => c.name === 'tail0')), own = head.getWorldPosition, q = new THREE.Vector3(); let cut = -9; const cuts = [];
      const chest = m.skeleton.bones[SI.getX(tail[0])] && head.parent, inv = new THREE.Matrix4();
      for (const e of [[0, 0.8, 0], [0, -0.8, 0], [0.42, 0, 0], [-0.35, 0, 0]]) {
        head.getWorldPosition = function (o) { this.quaternion.setFromEuler(new THREE.Euler(...e)); return own.call(this, o); };
        let worst = -9; for (let i = 0; i < 180; i++) p.update(1 / 60); p.group.updateMatrixWorld(true); m.skeleton.update();
        // (how far inside her back: the same place on the torso from behind, in the rest pose, against the point brought back to it)
        const cb = m.skeleton.bones.findIndex((b) => b === (head.parent.parent ?? chest)); inv.copy(m.skeleton.bones[cb].matrixWorld).invert().premultiply(new THREE.Matrix4().copy(m.skeleton.boneInverses[cb]).invert());
        for (const v of tail) { m.getVertexPosition(v, q).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (q.y < SH - 0.03 && q.y > 1.1 && Math.abs(q.x) < 0.1) worst = Math.max(worst, q.z + backAt(q.x, q.y)); }
        cuts.push(worst); cut = Math.max(cut, worst);
      }
      delete head.getWorldPosition;
      out.lods.push({ lod, tris: st.tris, calls: st.calls, luna: luna[lod], hair: hair.length, tail: tail.length, front, back, face, left, right, tie, tieZ, wave, cut, cuts, mean: mean(cols), dark: mean(cols.slice(0, Math.ceil(n * 0.15))), light: mean(cols.slice(-Math.ceil(n * 0.15))) }); p.dispose();
    }
    /** her back under the jersey, how far behind the middle (m): asked of the near figure's surface once, the ponytail left out */
    function backAt(x, y) {
      if (!backAt.t) { const g = mesh(first).geometry, S = g.attributes.aStrand, ix = g.index, keep = []; for (let i = 0; i < ix.count; i += 3) { const f = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (f.every((v) => Math.hypot(S.getX(v), S.getY(v), S.getZ(v)) < 0.1)) keep.push(...f); }
        const b = new THREE.BufferGeometry(); b.setAttribute('position', g.attributes.position); b.setIndex(keep); const m = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(); backAt.t = new Map(); backAt.at = (X, Y) => { ray.set(new THREE.Vector3(X, Y, -2), new THREE.Vector3(0, 0, 1)); const h = ray.intersectObject(m)[0]; return h && h.point.z < 0 ? -h.point.z : 0; }; }
      const X = Math.round(x * 100) / 100, Y = Math.round(y * 100) / 100, k = X + ',' + Y; if (!backAt.t.has(k)) backAt.t.set(k, backAt.at(X, Y)); return backAt.t.get(k);
    }

    // ---- the clothes, near figure and middle one, in her rest pose
    const scan = (see, at, a, b, step, way) => { const o = []; for (let v = a; step > 0 ? v <= b : v >= b; v += step) { const [x, y] = at(v), h = see(x, y, way); o.push([v, h?.kind ?? 'none']); } return o; };
    /** the runs of navy and white along a line: how many, and how even */
    const stripes = (s) => { const runs = []; for (const [v, k] of s) { if (k !== 'navy' && k !== 'white') continue; const l = runs[runs.length - 1]; if (l?.k === k) l.to = v; else runs.push({ k, from: v, to: v }); } const w = runs.slice(1, -1).map((r) => Math.abs(r.to - r.from)); return { n: runs.length, min: Math.min(...w), max: Math.max(...w), cloth: s.filter((e) => e[1] === 'navy' || e[1] === 'white').length / s.length }; };
    const part = (s, k) => s.filter((e) => e[1] === k).length / s.length, down = (sd) => (v) => [sd * (FIT.armX + Math.sin(FIT.a) * v), FIT.pivY - Math.cos(FIT.a) * v];
    const clothes = (p) => { const see = eyeOn(p), line = (x) => (v) => [x, v], o = {};
      o.front = stripes(scan(see, line(0.03), 1.0, 1.37, 0.001)); o.back = stripes(scan(see, line(0.1), 1.02, 1.36, 0.001, -1));
      const top = (x) => { for (let y = 1.45; y > 1.2; y -= 0.001) { const k = see(x, y)?.kind; if (k === 'navy') return y; } return 0; }; o.neck = [top(0), top(0.09), top(-0.09)];
      o.sleeves = [1, -1].map((sd) => { const s = scan(see, down(sd), 0.02, 0.43, 0.001), cloth = s.filter((e) => e[1] === 'navy' || e[1] === 'white'), end = cloth.length ? cloth[cloth.length - 1][0] : 0; return { ...stripes(s.filter((e) => e[0] <= end)), end, bare: part(s.filter((e) => e[0] > end + 0.02 && (e[0] < 0.385 || e[0] > 0.42)), 'skin') }; });
      o.bracelet = [1, -1].map((sd) => scan(see, down(sd), 0.385, 0.42, 0.0005).filter((e) => e[1] === 'leather').length / 2);
      o.shorts = [1, -1].map((way) => part(scan(see, line(0.09), 0.83, 0.97, 0.002, way), 'white')); o.legs = [0.12, -0.12].flatMap((x) => [1, -1].map((way) => part(scan(see, (v) => [x + Math.sign(x) * 0.026 * (0.8 - v) / 0.8 , v], 0.2, 0.75, 0.005, way), 'skin')));
      const hem = scan(see, line(0.11), 0.9, 0.7, -0.001); o.hem = hem.find((e) => e[1] === 'skin')?.[0] ?? 0;
      o.shoe = [0.16, -0.16].map((x) => { const s = scan(see, line(x), 0.004, 0.085, 0.001); return { sole: part(s.filter((e) => e[0] < 0.02 || e[1] === 'cream').slice(0, 16), 'cream'), tan: part(s.filter((e) => e[0] > 0.035), 'tan') }; }); return o; };
    out.clothes = [0, 1].map((lod) => { const p = buildPerson({ ...castPerson('kate-morgan'), quality: 'phone', lod }), o = clothes(p); p.dispose(); return o; });

    // ---- the wardrobe: every outfit whole, then a jacket over her shorts, and trousers under her jersey
    const { change, defaults, IDS, fitsOf } = await import(`/@fs${root}/src/ultra/wardrobe/outfits.ts`), plain = mesh(first).geometry.attributes.position.count;
    const dress = (wardrobe, lod) => buildPerson({ ...castPerson('kate-morgan'), quality: 'phone', lod, wardrobe });
    const hairOf = (p) => { const g = mesh(p).geometry, S = g.attributes.aStrand; let n = 0; for (let v = 0; v < S.count; v++) if (Math.hypot(S.getX(v), S.getY(v), S.getZ(v)) >= 0.1) n++; return n; };
    out.outfits = []; for (const id of IDS) for (const fit of fitsOf('kate-morgan')) for (const lod of [0, 1, 2]) { const p = dress(change(defaults(), id, fit), lod), st = p.stats(), m = mesh(p); out.outfits.push({ id, fit, lod, tris: st.tris, calls: st.calls, hers: p.group.userData.blocky === 'kate-morgan' && m.material.map.name === 'kate-page' && hairOf(p) === out.lods[lod].hair, changed: lod > 0 || m.geometry.attributes.position.count !== plain }); p.dispose(); }
    { const slot = (slots) => { const p = dress({ ...defaults(), slots, fits: slots.top ? { top: 'classic' } : {} }, 0), o = clothes(p); p.dispose(); return { stripes: o.front.n, shorts: o.shorts[0], legs: Math.max(...o.legs) }; }; out.pieces = { jacket: slot({ top: 'aurora_shift_set' }), trousers: slot({ bottom: 'nightfall_tailoring' }) }; }

    // ---- the face: what the game shows while she stands, talks and is taken with somebody
    { const p = first, g = mesh(p).geometry, uv = g.attributes.uv, base = Float32Array.from(uv.array), seen = new Set(), D = [CELLS.shut.x - CELLS.open.x, CELLS.heart.x - CELLS.open.x, CELLS.talk.x - CELLS.mouth.x];
      const watch = (s) => { for (let i = 0; i < s * 60; i++) { p.update(1 / 60); let eye = 0, mouth = 0; for (let v = 0; v < uv.count; v++) { const d = Math.round((uv.getX(v) - base[v * 2]) * PAGE.w); if (!d) continue; if (base[v * 2 + 1] < 300 / PAGE.h) eye = d; else mouth = d; } seen.add(`${eye === 0 ? 'open' : Math.abs(eye - D[0]) < 2 ? 'shut' : Math.abs(eye - D[1]) < 2 ? 'hearts' : '?' + eye}/${mouth === 0 ? 'closed' : Math.abs(mouth - D[2]) < 2 ? 'talk' : '?' + mouth}`); } };
      watch(8); p.say('', 4); watch(4); watch(1); p.setExpression('hearts', 1); watch(1); p.say('', 3); watch(3); p.setExpression('hearts', 0); out.rows = [...seen].sort(); }
    const cell = (c, f) => { for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) { const i = (y * PAGE.w + x) * 4; f(c.x0 + ((x + 0.5 - c.x) / c.w) * (c.x1 - c.x0), c.y1 - ((y + 0.5 - c.y) / c.h) * (c.y1 - c.y0), [img.data[i], img.data[i + 1], img.data[i + 2]]); } }, area = (c) => ((c.x1 - c.x0) / c.w) * ((c.y1 - c.y0) / c.h);
    const skin = (() => { const s = [0, 0, 0]; let n = 0; cell(CELLS.front, (x, y, c) => { if (x > 28 && x < 34 && y > 24 && y < 30) { n++; c.forEach((v, d) => (s[d] += v)); } }); return s.map((v) => v / n); })();
    out.lips = Object.fromEntries(['mouth', 'talk'].map((k) => { let rose = 0, dark = 0, teeth = 0, x1 = 0, y0 = 99, y1 = -99; cell(CELLS[k], (x, y, c) => { const a = area(CELLS[k]); if (Math.min(...c) > 215) teeth += a; else if (c[0] < 150) dark += a; else if (y < 34 && c[0] / c[1] > (skin[0] / skin[1]) * 1.06 && c[1] < skin[1] * 0.93) { rose += a; x1 = Math.max(x1, x); if (x < 6) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } }); return [k, { rose, dark, teeth, wide: 2 * x1, high: y1 - y0 }]; }));
    out.eyes = Object.fromEntries(['open', 'shut', 'heart'].map((k) => { const sum = [0, 0, 0], iris = [0, 0, 0]; let brown = 0, black = 0, ink = 0, blue = 0, white = 0, red = 0; cell(CELLS[k], (x, y, c) => { const a = area(CELLS[k]), [r, g, b] = c, inky = Math.max(r, g, b) < 60;
      if (y > 84) { if (inky) black += a; else if (r < 185 && r > g * 1.3 && g > b * 1.2) { brown += a; c.forEach((v, d) => (sum[d] += v * a)); } } else if (inky) ink += a; else if (b > r + 12 && r < 140) { blue += a; c.forEach((v, d) => (iris[d] += v * a)); } else if (Math.min(r, g, b) > 185) white += a; else if (r > 190 && g < 110) red += a; }); return [k, { brown, black, ink, blue, white, red, mean: sum.map((v) => Math.round(v / Math.max(1e-6, brown))), iris: iris.map((v) => Math.round(v / Math.max(1e-6, blue))) }]; }));
    // the freckles: small places darker than the skin round them, on the cheeks and nose and on the chin
    { const c = CELLS.front, at = (x, y) => { const i = (y * PAGE.w + x) * 4; return img.data[i + 1]; }, sx = c.w / (c.x1 - c.x0), sy = c.h / (c.y1 - c.y0), count = (x0, x1, y0, y1) => { let n = 0; for (let y = Math.round(c.y + (c.y1 - y1) * sy); y < c.y + (c.y1 - y0) * sy; y++) for (let x = Math.round(c.x + (x0 - c.x0) * sx); x < c.x + (x1 - c.x0) * sx; x++) { const v = at(x, y); let round = 0, least = true; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const w = at(x + a, y + b); if (Math.max(Math.abs(a), Math.abs(b)) === 4) round += w / 32; else if ((a || b) && (w < v || (w === v && (b < 0 || (b === 0 && a < 0))))) least = false; } if (least && round - v > 5) n++; } return n; };
      out.freckles = { cheek: count(12, 40, 40, 56), chin: count(4, 32, 4, 20) }; }
    first.dispose();

    // ---- the driving arms
    const { buildBlockyArms, armLookOf } = await import('/blocky/arms.ts'), { characterLook } = await import(`/@fs${root}/src/game/drivers.ts`), arms = (id, sex) => { const look = armLookOf(id, characterLook('closer', id, sex, 1).look); return { look, A: buildBlockyArms({ look, quality: 'high', roundTach: true }) }; };
    const { look, A } = arms('kate-morgan', 'f'), chad = arms('chad', 'm').A, names = []; let navy = 0, white = 0, brown = 0, cloth = 0;
    A.group.traverse((o) => { if (!o.isMesh) return; names.push(o.name); if (o.name !== 'sleeves') return; const C = o.geometry.attributes.color, ix = o.geometry.index; cloth = ix.count / 3; for (let i = 0; i < ix.count; i += 3) { const k = kind([0, 1, 2].map((d) => srgb(C.getComponent(ix.getX(i), d)))); if (k === 'navy') navy++; else if (k === 'white') white++; else if (k === 'leather') brown++; } });
    out.arms = { sleeve: look.sleeve.kind, band: !!look.fitBand, names, cloth, navy, white, brown, tris: A.stats.tris, chad: chad.stats.tris, calls: A.stats.calls };
    const c = document.createElement('canvas'); c.width = PAGE.w; c.height = PAGE.h; const px = new Uint8ClampedArray(img.data); for (let i = 3; i < px.length; i += 4) px[i] = 255; c.getContext('2d').putImageData(new ImageData(px, PAGE.w, PAGE.h), 0, 0); out.png = c.toDataURL('image/png'); out.chin = chin; out.shoulder = SH; out.px = PX;
    return out;
  }, ROOT);
  writeFileSync(path.join(OUT, 'page.png'), Buffer.from(R.png.split(',')[1], 'base64')); delete R.png;
  writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(R, null, 1));
  const mm = (v) => `${Math.round(v * 1000)} mm`, lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b, up = (y) => y - R.chin;
  // (what the modules of every figure ask for when they are read, whoever is built: two of the wardrobe's pieces and the hands' fine skin)
  const others = pictures.filter((u) => !/\/(muse-bow\.glb|black-crown\.glb|hand\.webp)$/.test(u.split('?')[0]));
  check('she loads alone: nobody else\'s face or figure, only her own page', R.figure === 'kate-morgan' && others.length === 0 && R.maps.length === 1 && R.maps[0] === 'kate-page', `${R.maps.join(', ')}; asked for: ${pictures.map((u) => u.split('/').pop()).join(', ') || 'nothing'}`);
  for (const l of R.lods) {
    check(`LOD ${l.lod}: warm sandy blonde, darker and lighter strands`, l.hair > 40 && l.mean[0] > 170 && l.mean[0] > l.mean[1] * 1.15 && l.mean[0] > l.mean[2] * 1.6 && lum(l.dark) < lum(l.mean) * 0.8 && lum(l.light) > lum(l.mean) * 1.08, `${l.mean} from ${l.dark} to ${l.light}`);
    check(`LOD ${l.lod}: a low ponytail behind, past the shoulders`, l.tail > 20 && up(l.tie) < 24 * R.px && l.tieZ < -0.05 && R.shoulder - l.back > 0.12 && R.shoulder - l.front < 0, `tied ${mm(up(l.tie))} above the chin's line; ${mm(R.shoulder - l.back)} below the shoulders behind, ${mm(l.front - R.shoulder)} above them in front`);
    check(`LOD ${l.lod}: wavy, a loose strand each side, off the face`, l.wave > [0.15, 0.11, 0.03][l.lod] && l.face === 0 && up(l.left) < 0.03 && up(l.right) < 0.03, `the strands sway by ${l.wave.toFixed(3)}; strands to ${mm(up(l.left))} and ${mm(up(l.right))} from the chin; ${l.face} points over the face`);
    check(`LOD ${l.lod}: the ponytail stays outside her when the head turns or bows`, l.cut < 0.004, `never nearer than ${mm(-l.cut)} outside her back (turned left, right, bowed down, back: ${l.cuts.map((v) => mm(-v)).join(', ')})`);
    check(`LOD ${l.lod}: within the phone budget, no more than Luna`, l.tris <= CAST_BUDGET[l.lod].tris && l.tris <= l.luna && l.calls === 1, `${l.tris} triangles (Luna ${l.luna}), ${l.calls} draw call(s)`);
  }
  R.clothes.forEach((c, i) => {
    const near = `LOD ${i}`; check(`${near}: a navy and white striped top, front and back`, [c.front, c.back].every((s) => s.n >= 14 && s.n <= 20 && s.cloth > 0.93 && s.min > 0.012 && s.max < 0.032), JSON.stringify([c.front, c.back]));
    check(`${near}: a boat neck, wide and nearly level`, c.neck.every((y) => y > 1.36) && Math.max(...c.neck) - Math.min(...c.neck) < 0.025, c.neck.map((y) => y.toFixed(3)).join(', '));
    check(`${near}: three-quarter sleeves, striped, the forearm bare`, c.sleeves.every((s) => s.n >= 8 && s.end > 0.25 && s.end < 0.3 && s.bare > 0.97), JSON.stringify(c.sleeves));
    check(`${near}: white shorts, bare legs`, c.shorts.every((v) => v > 0.95) && c.hem > 0.74 && c.hem < 0.84 && c.legs.every((v) => v > 0.97), `the hem at ${c.hem.toFixed(3)} m; legs ${c.legs.map((v) => v.toFixed(2)).join(', ')}`);
    check(`${near}: tan deck shoes, a pale sole`, c.shoe.every((s) => s.sole > 0.6 && s.tan > 0.6), JSON.stringify(c.shoe));
    check(`${near}: a thin brown bracelet on the left wrist only`, c.bracelet[0] >= 5 && c.bracelet[0] <= 14 && c.bracelet[1] === 0, `${c.bracelet[0]} mm`);
  });
  check('the driving arms: her striped sleeve pushed up, and the band', R.arms.sleeve === 'rolled' && R.arms.band && R.arms.navy > 300 && R.arms.white > 300 && R.arms.brown > 50 && R.arms.names.length <= 2 && R.arms.calls <= 2 && R.arms.tris <= R.arms.chad * 1.1, JSON.stringify(R.arms));
  const o0 = R.outfits, bad = o0.filter((o) => !o.hers || !o.changed || o.calls !== 1 || o.tris > CAST_BUDGET[o.lod].tris);
  check('every outfit goes on this figure, within budget', o0.length >= 45 && bad.length === 0, `${o0.length / 3} outfits at three levels; ${bad.length ? 'not: ' + JSON.stringify(bad) : `at most ${[0, 1, 2].map((n) => Math.max(...o0.filter((o) => o.lod === n).map((o) => o.tris))).join(' / ')} triangles`}`);
  check('a jacket alone goes over her shorts, trousers alone under her jersey', R.pieces.jacket.stripes < 6 && R.pieces.jacket.legs > 0.9 && R.pieces.trousers.stripes >= 14 && R.pieces.trousers.legs < 0.05, JSON.stringify(R.pieces));
  check('five faces: at rest, blinking, talking, hearts, hearts talking', ['open/closed', 'shut/closed', 'open/talk', 'hearts/closed', 'hearts/talk'].every((k) => R.rows.includes(k)) && R.rows.every((k) => !k.includes('?')), R.rows.join(', '));
  const q = R.lips; check('full lips, a closed smile', q.mouth.rose > 85 && q.mouth.wide > q.mouth.high * 1.4 && q.mouth.high > 6.5 && q.mouth.teeth < 0.5, JSON.stringify(q.mouth)); check('talking: open lips and teeth', q.talk.rose > 60 && q.talk.teeth > 8 && q.talk.dark > 8 && q.talk.high > q.mouth.high, JSON.stringify(q.talk));
  for (const [k, e] of Object.entries(R.eyes)) { const [a, b, c] = e.mean; check(`eye ${k}: a brown brow, black lashes`, e.brown > 90 && e.black < 2 && a > 105 && a < 185 && a > b * 1.3 && b > c * 1.2 && e.ink > (k === 'open' ? 60 : 10), JSON.stringify(e)); }
  { const e = R.eyes.open, [r, g, b] = e.iris; check('large blue-grey eyes', e.blue > 90 && e.white > 80 && b > g && g > r && b - r > 25 && b - r < 110 && R.eyes.heart.red > 60, `iris ${e.iris}`); }
  check('freckles over the nose and cheeks, hardly any on the chin', R.freckles.cheek >= 25 && R.freckles.chin <= R.freckles.cheek / 8, JSON.stringify(R.freckles));
  const before = process.argv.find((a) => a.startsWith('--before='))?.slice(9);
  if (before) {
    const old = await browser.newPage(); old.setDefaultTimeout(900000); let served = 0;
    await old.route(/decals\/kate-morgan\.webp/, (r) => { if (r.request().resourceType() === 'script') return r.continue(); served++; return r.fulfill({ body: readFileSync(before), contentType: 'image/webp' }); });
    await old.goto(`http://127.0.0.1:${PORT}/test-cast.html?who=kate-morgan&lod=0&quality=high`);
    await old.waitForFunction(() => window.__cast?.ready, null, { timeout: 900000 }); await hashes(old);
    const was = await old.evaluate(() => window.__faces()), diff = Object.keys(was).filter((k) => was[k] !== faces[k]);
    check('only her face changed', served > 0 && diff.join() === 'kate-morgan', `changed: ${diff.join(', ')}; the same: ${Object.keys(was).filter((k) => !diff.includes(k)).map((k) => `${k} ${was[k]}`).join(', ')}`);
    await old.close();
  }
  const md5 = createHash('md5').update(readFileSync(path.join(ROOT, 'src/ui/assets/cast/kate-morgan.webp'))).digest('hex');
  check('a new portrait', !OLD_PORTRAITS.includes(md5), md5);
  check('no page errors', errors.length === 0, errors.join(' | '));
} finally { await browser.close(); try { process.kill(-server.pid); } catch { server.kill(); } }
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
