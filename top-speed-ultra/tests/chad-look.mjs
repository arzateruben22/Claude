// Chad's look (owner-refs/briefs/chad-fans-2026-12-21.md, Part 1): sunglasses worn over the eyes, the suit
// double-breasted and buttoned, a gentleman's cut. Checks:
//   1. the sunglasses' lenses cover both of the decal's eyes (faces.ts DECALS.chad, read from the source, not from
//      figure.ts) at every level of detail, in the figure's own frame; and on screen, in a phone's third-person view at
//      1 m and at 4 m, both eyes' areas are the lens's dark
//   2. the suit: six buttons in two columns of three, below a short V (the front closed); peak lapels
//   3. the hair (second take, the same evening: "The hair needs too look better and have black hair"; blocky/hair.ts): style
//      'gent' in jet black #0D0E12, nothing of it brown at any level; parted on his left; tight at the ears, thinner toward
//      the neck; at most 4,000 / 700 / 60 triangles more on the head than the brown cut of that afternoon at LOD 0 / 1 / 2;
//      the decal's brows black and its beard's dots finer and fainter, its transparency untouched; the sunglasses nowhere
//      more than 8 mm outside the head's sides; the old style 'chad' and the single-breasted suit still in the code
//      and the diamond watch ("Also make Chad have a diamond watch"; blocky/watch.ts): on his left wrist, below the cuff and
//      outside it, on foot at every level and on the driving arm, where the dial faces his eyes and the arms stay two draw
//      calls; within its triangle budgets; only his has diamonds; its glint still with reduced motion
//   4. the figure's boxes, blobs and triangles before (today's look, rebuilt from the same code) and after, at each level
//      of detail, each piece's share, and the cast's phone budget (tests/regression.mjs CAST_BUDGET) at LOD 0, 1, 2
//   5. the portrait file changed (320 x 400) and the game's menu and picker load it (dist/top-speed-ultra.html at 390 x
//      844); frames of both in control/onfoot/chad-fans-2026-12-21/hair/
//   node tests/chad-look.mjs            (after npm run build; GAME_HTML=<file> to test another build)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html');
const PICS = path.join(ROOT, 'control', 'onfoot', 'chad-fans-2026-12-21', 'hair');
const OUT = path.join(ROOT, 'tests', 'out', 'chad-look');
mkdirSync(PICS, { recursive: true }); mkdirSync(OUT, { recursive: true });
const CAST_BUDGET = { 0: { tris: 90000, calls: 24 }, 1: { tris: 14000, calls: 2 }, 2: { tris: 2500, calls: 1 } };
// the portraits before: the swept-back brown hair (git 94d461f12), the brown gentleman's cut (git 1a8bcdb7e)
const OLD_PORTRAIT_MD5 = ['3646d647e5c26212a0c8aa2d44b94cba', 'f78bf01aa765f46e053b6358da22ce2f'];
// the head's triangles (the head bone: hair, face, glasses, ears) with that brown cut (git 6de3af40d), and what may be added
const HEAD_BEFORE = [5088, 1744, 240], HEAD_MORE = [4000, 700, 60];
// his left forearm's before the watch, and what the watch may add there; and on the driving arm
const FORE_BEFORE = [600, 216, 24], WATCH_MORE = [1500, 300, 12], WATCH_DRIVE = 3000;
// the brown decal (git a9b9c631c): its transparency's fingerprint, and how many dark pixels its beard's dots had
const DECAL_ALPHA = '4acf16592fab7e827cf6e1a483c136a6', DOTS_BEFORE = 4275;

const results = [];
function expect(ok, msg) { if (!ok) throw new Error(msg); }
async function check(name, fn) {
  const t0 = Date.now();
  try { const note = (await fn()) ?? ''; results.push({ name, ok: true, note }); console.log(`  PASS  ${name}  ${note}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
  catch (e) { results.push({ name, ok: false, note: e.message }); console.log(`  FAIL  ${name}  ${e.message}`); }
}

// the decal's eyes as faces.ts has them (the crop's 0..1 coordinates, y down)
const faces = readFileSync(path.join(ROOT, 'src/onfoot/blocky/faces.ts'), 'utf8');
const dm = /\n\s*chad: \{ url: chadUrl, aspect: (\d+) \/ (\d+), w: ([\d.]+), cy: ([\d.]+), eyes: (\[\[[^\n]*?\]\]),/.exec(faces);
if (!dm) throw new Error('faces.ts: Chad\'s decal entry not found');
const DECAL = { aspect: Number(dm[1]) / Number(dm[2]), w: Number(dm[3]), cy: Number(dm[4]), eyes: JSON.parse(dm[5]) };

const PORT = process.env.PORT ?? '5794';
const server = spawn(path.join(ROOT, 'node_modules', '.bin', 'vite'), ['--config', 'src/onfoot/vite.config.ts', '--port', PORT, '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 120000); server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); res(); } }); });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(900000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/test-cast.html?who=chad&lod=0&quality=high&lit=view`);
  await page.waitForFunction(() => window.__cast?.ready || window.__cast?.error, null, { timeout: 900000 });
  const err = await page.evaluate(() => window.__cast.error); if (err) throw new Error(err);

  // every level of detail of a look, through figure.ts as the game builds it: what each MeshBuild call added
  const M = await page.evaluate(async (DECAL) => {
    const { buildFigure, layout } = await import('/blocky/figure.ts');
    const { MeshBuild } = await import('/blocky/geo.ts');
    const { LOOKS } = await import('/blocky/spec.ts');
    const { B } = await import('/people/body.ts');
    let rec = null;
    const wrap = (k) => { const f = MeshBuild.prototype[k]; MeshBuild.prototype[k] = function (bone, c, size, color, o) { const i0 = this.idx.length; const r = f.apply(this, arguments); if (rec && k !== 'geo') rec.push({ k, bone, c: [...c], size: size.length ? [...size] : null, color, taperX: o?.taperX ?? null, q: !!o?.q, tris: (this.idx.length - i0) / 3 }); return r; }; };
    wrap('box'); wrap('blob');
    const run = (L) => [0, 1, 2].map((lod) => { rec = []; const y = layout(L); const mb = buildFigure(L, y, lod, null); const out = { lod, parts: rec, tris: mb.idx.length / 3, y: { W: y.W, Hh: y.Hh, D: y.D, headBase: y.headBase, shoulderTop: y.shoulderTop, waistY: y.waistY, tw: y.tw, H: y.H } }; rec = null; return out; });
    const now = LOOKS.chad;
    const clone = (o) => JSON.parse(JSON.stringify(o));
    const old = clone(now); old.hair.style = 'chad'; delete old.outer.double; old.outer.buttons = 0x2e3339; delete old.acc.sunglasses;
    const noGlasses = clone(now); delete noGlasses.acc.sunglasses;
    const single = clone(now); delete single.outer.double; single.outer.buttons = 0x2e3339;
    const oldHair = clone(now); oldHair.hair.style = 'chad';
    // the cast's own builder at each level (what the venues, the picker and the crowd draw)
    const { buildPerson } = await import('/people/index.ts');
    const { castPerson } = await import('/cast.ts');
    const budget = [0, 1, 2].map((lod) => { const p = buildPerson({ ...castPerson('chad'), quality: 'phone', lod }); const s = p.stats(); p.dispose(); return { lod, tris: s.tris, calls: s.calls }; });
    return { look: clone(now), after: run(now), before: run(old), noGlasses: run(noGlasses), single: run(single), oldHair: run(oldHair), head: B.head, chest: B.chest, budget };
  }, DECAL);

  // the decal's eye rectangles in the figure's rest frame (faces.ts placed(): the decal its own shape on the head's
  // front, `w` of the head's width, its middle `cy` of the head's height up; x is the figure's left, the image's left
  // edge on the figure's right)
  const eyeRects = (y) => {
    const w = DECAL.w * y.W, h = w * DECAL.aspect, top = y.headBase + DECAL.cy * y.Hh + h / 2;
    return DECAL.eyes.map(([x0, y0, x1, y1]) => ({ x0: (x0 - 0.5) * w, x1: (x1 - 0.5) * w, y0: top - y1 * h, y1: top - y0 * h }));
  };
  const L = M.look, lens = L.acc.sunglasses?.lens;

  await check('chad look: the sunglasses cover both of the decal\'s eyes at LOD 0, 1 and 2, in front of the face (figure frame)', async () => {
    expect(L.acc.sunglasses && L.acc.sunglassesUp == null, JSON.stringify(L.acc));
    const rows = [];
    for (const lv of M.after) {
      const y = lv.y, eyes = eyeRects(y);
      const ls = lv.parts.filter((p) => p.k === 'box' && p.bone === M.head && p.color === lens && !p.q);
      expect(ls.length === (lv.lod === 2 ? 1 : 2), `LOD ${lv.lod}: ${ls.length} lens boxes`);
      for (const [i, e] of eyes.entries()) {
        const hit = ls.find((b) => b.c[0] - b.size[0] / 2 <= e.x0 && b.c[0] + b.size[0] / 2 >= e.x1 && b.c[1] - b.size[1] / 2 <= e.y0 && b.c[1] + b.size[1] / 2 >= e.y1 && b.c[2] - b.size[2] / 2 >= y.D / 2 - 1e-6);
        expect(hit, `LOD ${lv.lod}: eye ${i} ${JSON.stringify(e)} not under a lens ${JSON.stringify(ls.map((b) => [b.c, b.size]))}`);
        const m = Math.min(e.x0 - (hit.c[0] - hit.size[0] / 2), hit.c[0] + hit.size[0] / 2 - e.x1, e.y0 - (hit.c[1] - hit.size[1] / 2), hit.c[1] + hit.size[1] / 2 - e.y1);
        rows.push(`LOD ${lv.lod} eye ${i} margin ${(m * 1000).toFixed(1)} mm`);
      }
    }
    return rows.join('; ');
  });

  await check('chad look: on screen at 1 m and 4 m (390 x 844, front), both decal eyes are under the dark lens', async () => {
    const lv = M.after[0], eyes = eyeRects(lv.y), out = [];
    for (const d of [1, 4]) {
      await page.evaluate((a) => window.__cast.shot(a), `at${d}y0`);
      const file = path.join(OUT, `eyes-${d}m.png`);
      await page.screenshot({ path: file });
      for (const [i, e] of eyes.entries()) {
        // the rectangle's inner 70% (its edges sit near the frame), as pixels
        const ix = (e.x1 - e.x0) * 0.15, iy = (e.y1 - e.y0) * 0.15, z = lv.y.D / 2;
        const pts = await page.evaluate((p) => window.__cast.project(p), [[e.x0 + ix, e.y0 + iy, z], [e.x1 - ix, e.y1 - iy, z]]);
        const box = [Math.min(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]), Math.max(pts[0][0], pts[1][0]), Math.max(pts[0][1], pts[1][1])].map(Math.round);
        const dark = Number(execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("L")\nx0,y0,x1,y1=map(int,sys.argv[2:6])\npx=[im.getpixel((x,y)) for x in range(x0,x1+1) for y in range(y0,y1+1)]\nprint(sum(p<70 for p in px)/len(px))', file, ...box.map(String)]).toString());
        expect(box[2] - box[0] >= 3 && dark >= 0.7, `${d} m eye ${i}: box ${box}, dark share ${dark.toFixed(2)} (want 0.7+)`);
        out.push(`${d} m eye ${i}: ${box[2] - box[0]}x${box[3] - box[1]} px, ${(dark * 100).toFixed(0)}% dark`);
      }
    }
    return out.join('; ');
  });

  await check('chad look: the suit is double-breasted and buttoned: six buttons in two columns of three below a short V', async () => {
    expect(L.outer.kind === 'suit' && L.outer.double === true && L.outer.color === 0x1e2a49 && L.outer.buttons === 0xc9a45c && L.acc.pocketSquare != null, JSON.stringify(L.outer));
    const out = [];
    for (const lv of M.after) {
      const y = lv.y, bt = lv.parts.filter((p) => p.k === 'box' && p.bone === M.chest && p.color === L.outer.buttons);
      expect(bt.length === 6, `LOD ${lv.lod}: ${bt.length} buttons`);
      // (the columns: the buttons' x to 0.1 mm; mirror images of each other, three in each)
      const cols = [...new Set(bt.map((b) => b.c[0].toFixed(4)))].map(Number).sort((a, b) => a - b);
      expect(cols.length === 2 && Math.abs(cols[0] + cols[1]) < 1e-4 && cols.every((x) => bt.filter((b) => Math.abs(b.c[0] - x) < 1e-4).length === 3), `columns ${cols}`);
      const rowsY = [...new Set(bt.map((b) => b.c[1].toFixed(4)))];
      expect(rowsY.length === 3, `rows ${rowsY}`);
      // the V: the shirt panel tapered to its point (vFront); a short V, closed below it, every button below its point
      const v = lv.parts.find((p) => p.k === 'box' && p.bone === M.chest && p.color === L.top.color && p.taperX);
      const vBot = v.c[1] - v.size[1] / 2, chestH = y.shoulderTop - y.waistY;
      expect(v.size[1] <= 0.45 * chestH && bt.every((b) => b.c[1] + b.size[1] / 2 < vBot), `V ${v.size[1].toFixed(3)} m of a ${chestH.toFixed(3)} m chest; buttons ${bt.map((b) => b.c[1].toFixed(3))} under ${vBot.toFixed(3)}`);
      out.push(`LOD ${lv.lod}: 6 buttons at x ${cols.map((x) => x.toFixed(3)).join('/')} m in rows ${rowsY.join('/')}; V ${(v.size[1] / chestH * 100).toFixed(0)}% of the chest`);
    }
    // single-breasted (still in the code): one button, the V to the waist
    const s0 = M.single[0], sb = s0.parts.filter((p) => p.k === 'box' && p.bone === M.chest && p.color === 0x2e3339);
    expect(sb.length === 1, `single-breasted: ${sb.length} buttons`);
    return out.join('; ') + `; the single-breasted suit still builds with ${sb.length} button`;
  });

  await check('chad look: the hair is style "gent" in jet black; the old "chad" style still builds and is worn by nobody', async () => {
    expect(L.hair.style === 'gent' && L.hair.color === 0x0d0e12 && L.hair.sheen !== undefined, JSON.stringify(L.hair));
    const spec = readFileSync(path.join(ROOT, 'src/onfoot/blocky/spec.ts'), 'utf8'), fig = readFileSync(path.join(ROOT, 'src/onfoot/blocky/figure.ts'), 'utf8');
    expect(/case 'chad':/.test(fig) && /case 'gent':/.test(fig) && !/style: 'chad'/.test(spec), 'the styles in figure.ts / the looks in spec.ts');
    const g = M.after[0].tris, c = M.oldHair[0].tris;
    expect(g !== c, `the two styles build the same (${g})`);
    return `gent and chad styles both build (LOD 0 figure ${g} / ${c} tris); no look in spec.ts wears 'chad'`;
  });

  // the second take, measured on the mesh itself: every vertex's place, colour and bone, at each level
  const H = await page.evaluate(async (root) => {
    const { buildFigure, layout, ARM_ANGLE } = await import('/blocky/figure.ts');
    const { slickHair } = await import('/blocky/hair.ts');
    const { MeshBuild } = await import('/blocky/geo.ts');
    const { LOOKS } = await import('/blocky/spec.ts');
    const { B } = await import('/people/body.ts');
    const { fitted } = await import(`/@fs${root}/src/ultra/wardrobe/fit.ts`);
    const lin = (h) => [16, 8, 0].map((k) => { const v = ((h >> k) & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    const L = LOOKS.chad, y = layout(L), S = { W: y.W, Hh: y.Hh, D: y.D, r: Math.min(y.W, y.Hh, y.D) * 0.16, base: y.headBase, s: y.s }, out = [];
    const isC = (mb, v, c, e = 2e-3) => [0, 1, 2].every((k) => Math.abs(mb.col[v * 3 + k] - c[k]) < e);
    for (const lod of [0, 1, 2]) {
      const mb = buildFigure(L, y, lod, null), on = (b) => { let n = 0; for (let i = 0; i < mb.idx.length; i += 3) if (mb.bone[mb.idx[i]] === b) n++; return n; };
      // the hair on its own (its scalp line in black too, so that every vertex is hair)
      const h = new MeshBuild([0, 0]); slickHair(h, B.head, S, lod, { hair: L.hair.color, sheen: L.hair.sheen, scalp: L.hair.color });
      let warm = 0, light = 0, low = 0; const back = [null, null, null];
      for (let v = 0; v < h.verts; v++) {
        const [r, g, b] = [h.col[v * 3], h.col[v * 3 + 1], h.col[v * 3 + 2]], Y = (h.pos[v * 3 + 1] - y.headBase) / y.Hh;
        warm = Math.max(warm, r / b); light = Math.max(light, 0.2126 * r + 0.7152 * g + 0.0722 * b);
        if (Y < 0.56) low = Math.max(low, Math.abs(h.pos[v * 3]) - y.W / 2);                       // (beside and below the ears' tops)
        const t = -h.pos[v * 3 + 2] - y.D / 2;
        if (Math.abs(h.pos[v * 3]) < y.W * 0.3) { const k = Y > 0.7 && Y < 0.92 ? 0 : Y > 0.44 && Y < 0.62 ? 1 : Y < 0.33 ? 2 : -1; if (k >= 0) back[k] = Math.max(back[k] ?? -1, t); }
      }
      // the part: the scalp's colour on the finished head (figure.ts: the skin at 0.54), on his left (+x)
      const dim = (k) => Math.round(((L.skin >> k) & 255) * 0.54) << k, scalp = lin(dim(16) | dim(8) | dim(0)), px = [];
      const g = L.acc.sunglasses, gc = [g.frame, g.lens, g.glint].map(lin); let reach = -1, inner = 1;
      for (let v = 0; v < mb.verts; v++) {
        if (mb.bone[v] !== B.head) continue;
        const x = mb.pos[v * 3];
        if (isC(mb, v, scalp)) px.push(x / (y.W / 2));
        if (gc.some((c) => isC(mb, v, c, 1e-6))) {                                                       // (to the last digit: the hair passes close to the lens's black)
          reach = Math.max(reach, Math.abs(x) - y.W / 2); if (Math.abs(mb.pos[v * 3 + 2]) < y.D / 2 - S.r) inner = Math.min(inner, Math.abs(x) - y.W / 2); }
      }
      // the watch: its stones (tones brighter than white) by bone; along the arm from the shoulder's pivot, and out from its middle
      const A = [Math.sin(ARM_ANGLE), -Math.cos(ARM_ANGLE)], N = [Math.cos(ARM_ANGLE), Math.sin(ARM_ANGLE)], at = (v) => { const dx = mb.pos[v * 3] - y.armX, dy = mb.pos[v * 3 + 1] - y.pivY; return [dx * A[0] + dy * A[1], dx * N[0] + dy * N[1]]; };
      const stones = [], bones = new Set(); let cuffEnd = -1, cuffOut = 0;
      for (let v = 0; v < mb.verts; v++) {
        if (Math.max(mb.col[v * 3], mb.col[v * 3 + 1], mb.col[v * 3 + 2]) > 1.05) { stones.push(at(v)); bones.add(mb.bone[v]); }
        if (mb.bone[v] === B.foreL && isC(mb, v, [1, 1, 1])) { const [t, n] = at(v); cuffEnd = Math.max(cuffEnd, t); cuffOut = Math.max(cuffOut, n); }
      }
      const over = stones.filter(([t, n]) => t < cuffEnd && n < cuffOut).length;
      let box = null;
      if (lod === 2) { const c = lin(0xb4cbe6), b = new Set(); let t0 = 9, t1 = -9; for (let v = 0; v < mb.verts; v++) if (isC(mb, v, c)) { const [t] = at(v); t0 = Math.min(t0, t); t1 = Math.max(t1, t); b.add(mb.bone[v]); } box = { t0, t1, bones: [...b] }; }
      out.push({ lod, head: on(B.head), foreL: on(B.foreL), foreR: on(B.foreR), hair: h.tris, warm, light, low, back, part: px, reach, inner, stones: stones.length, bones: [...bones], over, tMin: Math.min(...stones.map((p) => p[0])), cuffEnd, wrist: y.upper + y.fore, box });
    }
    const others = Object.values(LOOKS).filter((l) => l.id !== 'chad').map((l) => { const m = buildFigure(l, layout(l), 0, null); let n = 0; for (const v of m.col) if (v > 1.05) n++; return { id: l.id, diamonds: !!l.acc.watch?.diamonds, bright: n }; });
    const crown = fitted(L, { slots: { top: 'aurora_shift_set' }, fits: { top: 'classic' } });
    return { out, others, foreL: B.foreL, watch: L.acc.watch, crown: { top: crown.pieces?.top, watch: crown.acc.watch } };
  }, ROOT);

  await check('chad look: black hair at every level, parted on his left, tight at the ears and thinner toward the neck', async () => {
    const rows = [];
    for (const h of H.out) {
      // (the brown cut's #6B4A34 is 4.4 times as red as it is blue; the clipped edges' charcoal, the warmest here, 1.13)
      expect(h.warm < 1.3 && h.light < 0.08, `LOD ${h.lod}: the warmest hair vertex is ${h.warm.toFixed(2)} times as red as blue, the lightest ${h.light.toFixed(3)} linear`);
      expect(h.part.length >= 4 && h.part.every((x) => x > 0.3 && x < 0.55), `LOD ${h.lod}: the part's scalp at x ${h.part.map((x) => x.toFixed(2))} (shares of the half width, his left +)`);
      // (the far level's one big facet behind the ear stands off to clear the head's corner: under a pixel at that distance)
      expect(h.low <= (h.lod === 2 ? 0.015 : 0.008), `LOD ${h.lod}: hair ${(h.low * 1000).toFixed(1)} mm out from the head beside the ears`);
      // (at the crown's back, the middle, the nape; the far level has no points in the middle)
      const b = h.back.filter((t) => t !== null);
      expect(b.length === (h.lod === 2 ? 2 : 3) && b.every((t, k) => k === 0 || t < 0.75 * b[k - 1]), `LOD ${h.lod}: the back's thickness from the crown to the nape ${b.map((t) => (t * 1000).toFixed(1))} mm`);
      rows.push(`LOD ${h.lod}: ${h.hair} tris of hair; ${(h.low * 1000).toFixed(1)} mm out beside the ears; the back ${b.map((t) => (t * 1000).toFixed(0)).join(' > ')} mm; the part at x ${Math.min(...h.part).toFixed(2)}-${Math.max(...h.part).toFixed(2)}`);
    }
    return rows.join('; ');
  });
  await check('chad look: the head within its triangle budget (4,000 / 700 / 60 over the brown cut\'s)', async () => {
    for (const h of H.out) expect(h.head <= HEAD_BEFORE[h.lod] + HEAD_MORE[h.lod], `LOD ${h.lod}: ${h.head} head triangles (${HEAD_BEFORE[h.lod]} + ${HEAD_MORE[h.lod]} at most)`);
    return H.out.map((h) => `LOD ${h.lod}: ${HEAD_BEFORE[h.lod]} -> ${h.head} (${h.head - HEAD_BEFORE[h.lod] >= 0 ? '+' : ''}${h.head - HEAD_BEFORE[h.lod]} of ${HEAD_MORE[h.lod]})`).join('; ');
  });
  await check('chad look: the sunglasses lie on the head: nothing of them more than 8 mm outside its sides', async () => {
    for (const h of H.out) expect(h.reach <= 0.008 && (h.lod === 2 || (h.inner >= 0.0005 && h.inner <= 0.003)), `LOD ${h.lod}: ${(h.reach * 1000).toFixed(1)} mm outside the head's sides, the arms ${(h.inner * 1000).toFixed(1)} mm off the skin`);
    return H.out.map((h) => `LOD ${h.lod}: ${h.reach < 0 ? 'inside the head\'s sides' : (h.reach * 1000).toFixed(1) + ' mm out, the arms ' + (h.inner * 1000).toFixed(1) + ' mm off the skin'}`).join('; ');
  });
  await check('chad look: the decal\'s brows are black, the beard\'s dots finer and fainter, its transparency as it was', async () => {
    const r = JSON.parse(execFileSync('python3', ['-c', `
import sys, json, hashlib
import numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(int); al = a[..., 3]; vis = al > 200
brow = a[:80][vis[:80]][:, :3]                                                     # (the rows above the eyes: the brows alone)
beard = a[240:][al[240:] > 90]; mouth = beard[:, :3].max(1) < 40                     # (the mouth is drawn darker than any dot)
dots = beard[~mouth][:, :3]; dark = dots.mean(1) < 150
brown = ((a[..., 0] - a[..., 2] > 25) & (a[..., 0] < 130) & vis).sum()
print(json.dumps(dict(size=[a.shape[1], a.shape[0]], alpha=hashlib.md5(al.astype(np.uint8).tobytes()).hexdigest(), brow=brow.mean(0).tolist(), dark=int(dark.sum()), tone=dots[dark].mean(0).tolist(), brown=int(brown))))`, path.join(ROOT, 'src/onfoot/blocky/decals/chad.webp')]).toString());
    expect(r.size.join() === '512,414' && r.alpha === DECAL_ALPHA, `size ${r.size}, alpha ${r.alpha}`);
    expect(r.brown === 0 && r.brow.every((v, k) => Math.abs(v - [13, 14, 18][k]) < 8), `brown pixels ${r.brown}, the brows' mean ${r.brow.map(Math.round)}`);
    expect(r.dark > 0.15 * DOTS_BEFORE && r.dark < 0.6 * DOTS_BEFORE && Math.max(...r.tone) - Math.min(...r.tone) < 45, `${r.dark} dark dot pixels (were ${DOTS_BEFORE}), their tone ${r.tone.map(Math.round)}`);
    return `brows ${r.brow.map(Math.round)}; the dots' dark pixels ${DOTS_BEFORE} -> ${r.dark}, their tone ${r.tone.map(Math.round)}; transparency unchanged`;
  });
  await check('chad look: the diamond watch on foot: his left wrist, below the cuff and outside it, at every level; only his has diamonds', async () => {
    expect(H.watch?.diamonds === true && H.watch.side === 'L', JSON.stringify(H.watch));
    for (const h of H.out) {
      expect(h.foreL - FORE_BEFORE[h.lod] <= WATCH_MORE[h.lod] && h.foreL > FORE_BEFORE[h.lod], `LOD ${h.lod}: ${h.foreL - FORE_BEFORE[h.lod]} triangles more on the left forearm (${WATCH_MORE[h.lod]} at most)`);
      if (h.lod < 2) expect(h.stones > 100 && h.bones.length === 1 && h.bones[0] === H.foreL && h.over === 0 && h.tMin > h.cuffEnd - 0.012, `LOD ${h.lod}: ${h.stones} stone vertices on bones ${h.bones} (the left forearm is ${H.foreL}), ${h.over} of them inside the cuff, the first ${((h.tMin - h.cuffEnd) * 1000).toFixed(0)} mm from its end`);
      else expect(h.box.bones.length === 1 && h.box.bones[0] === H.foreL && h.box.t1 > h.cuffEnd, `LOD 2: ${JSON.stringify(h.box)}, the cuff to ${h.cuffEnd}`);
    }
    expect(H.others.length === 7 && H.others.every((o) => !o.diamonds && o.bright === 0), JSON.stringify(H.others));
    expect(H.crown.top === undefined || H.crown.watch?.diamonds === true, `in the Black Crown outfit: ${JSON.stringify(H.crown)}`);
    return H.out.map((h) => `LOD ${h.lod}: +${h.foreL - FORE_BEFORE[h.lod]} tris (${WATCH_MORE[h.lod]} at most)`).join('; ') + `; the cuff ends ${((H.out[0].wrist - H.out[0].cuffEnd) * 1000).toFixed(0)} mm above the wrist's joint; none on the other seven; kept in the wardrobe's own-watch outfit`;
  });

  // ---- the driving arm (blocky/arms.ts), as the car builds it
  const armsOf = () => page.evaluate(async (root) => {
    const { buildBlockyArms, armLookOf } = await import('/blocky/arms.ts');
    const { LOOKS } = await import('/blocky/spec.ts');
    const { characterLook } = await import(`/@fs${root}/src/game/drivers.ts`);
    const { EYE } = await import(`/@fs${root}/src/preview/spec.ts`);
    const out = [];
    for (const id of Object.keys(LOOKS)) for (const quality of ['high', 'phone']) {
      const A = buildBlockyArms({ look: armLookOf(id, characterLook('closer', id, 'm', 1).look), quality, roundTach: true });
      A.setWheelAngle(0, 0); A.group.updateMatrixWorld(true);
      const ms = A.group.children.filter((m) => m.isSkinnedMesh), sl = ms.find((m) => m.name === 'sleeves'), g = sl?.geometry, r = { id, quality, meshes: ms.map((m) => m.name), calls: A.stats.calls, stones: 0 };
      if (g) {
        const P = g.attributes.position, K = g.attributes.aLod, C = g.attributes.color, N = g.attributes.normal, bone = g.attributes.skinIndex, p = EYE.clone(), wrist = A.sunPoints[4], dir = wrist.clone().sub(A.sunPoints[5]).normalize();
        const bones = new Set(), dial = EYE.clone().set(0, 0, 0), nrm = dial.clone(); let t0 = 9, t1 = -9, cuff = -9, tris = 0, nd = 0;
        const mine = (i) => id === 'chad' && Math.abs(K.getX(i) - 0.82) > 1e-4;
        for (let i = 0; i < P.count; i++) {
          p.fromBufferAttribute(P, i); const t = p.clone().sub(wrist).dot(dir);
          if (K.getY(i) > 1.5) { r.stones++; bones.add(bone.getX(i)); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
          if (bone.getX(i) === 4 && !mine(i) && C.getX(i) > 0.99 && C.getZ(i) > 0.99) cuff = Math.max(cuff, t);
          if (mine(i) && K.getY(i) === 0 && C.getZ(i) > 0.6) { dial.add(p); nrm.x += N.getX(i); nrm.y += N.getY(i); nrm.z += N.getZ(i); nd++; }
        }
        for (let k = 0; k < g.index.count; k += 3) if (mine(g.index.getX(k))) tris++;
        if (nd) { dial.divideScalar(nd); r.faces = +nrm.normalize().dot(EYE.clone().sub(dial).normalize()).toFixed(2); }
        Object.assign(r, { bones: [...bones], t0, t1, cuff, tris });
        // the glint's uniform, as the material's own shader patch hands it over, before and after the wheel turns
        const sh = { vertexShader: '', fragmentShader: '', uniforms: {} }; sl.material.onBeforeCompile(sh, null);
        if (sh.uniforms.uGlint) { const u = sh.uniforms.uGlint; r.glint = [u.value]; A.setWheelAngle(0.8, 0); r.glint.push(u.value); }
      }
      A.dispose(); out.push(r);
    }
    return out;
  }, ROOT);
  const arms = await armsOf();
  await check('chad look: the diamond watch on the driving arm: the left wrist, between the cuff and the hand, its dial to his eyes; still two draw calls', async () => {
    const out = [];
    for (const r of arms.filter((x) => x.id === 'chad')) {
      expect(r.meshes.join() === 'skin,sleeves' && r.calls === 2, `${r.quality}: ${r.meshes} (${r.calls} calls)`);
      expect(r.stones > 500 && r.bones.join() === '4' && r.t0 > r.cuff - 0.004 && r.t1 < 0.006, `${r.quality}: ${r.stones} stone vertices on bones ${r.bones}; along the forearm ${(r.t0 * 1000).toFixed(0)} to ${(r.t1 * 1000).toFixed(0)} mm of the wrist, the cuff ends at ${(r.cuff * 1000).toFixed(0)}`);
      expect(r.tris <= WATCH_DRIVE && r.faces > 0.6, `${r.quality}: ${r.tris} triangles (${WATCH_DRIVE} at most); the dial faces his eye by ${r.faces}`);
      out.push(`${r.quality}: ${r.tris} tris, ${(r.t0 * 1000).toFixed(0)} to ${(r.t1 * 1000).toFixed(0)} mm of the wrist (the cuff ends at ${(r.cuff * 1000).toFixed(0)}), the dial to the eye ${r.faces}, ${r.calls} calls`);
    }
    const rest = arms.filter((x) => x.id !== 'chad');
    expect(rest.length === 14 && rest.every((x) => x.stones === 0 && !x.glint), JSON.stringify(rest.filter((x) => x.stones || x.glint)));
    return out.join('; ') + '; no stones on the other seven\'s arms';
  });
  await check('chad look: the watch\'s glint moves with the wheel, and not at all with reduced motion', async () => {
    const g = arms.find((x) => x.id === 'chad').glint;
    expect(g && Math.abs(g[1] - g[0]) > 0.3, `turning the wheel 0.8 rad: ${g}`);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const q = (await armsOf()).find((x) => x.id === 'chad').glint;
    await page.emulateMedia({ reducedMotion: null });
    expect(q && q[0] === q[1], `with reduced motion: ${q}`);
    return `the wheel turned 0.8 rad: ${g.map((v) => v.toFixed(2)).join(' -> ')}; reduced motion: ${q.join(' -> ')}`;
  });

  await check('chad look: boxes, blobs and triangles before and after at each level; within the cast\'s phone budget', async () => {
    const n = (lv) => ({ boxes: lv.parts.filter((p) => p.k === 'box' && p.tris > 0).length, blobs: lv.parts.filter((p) => p.k === 'blob').length, tris: lv.tris });
    const rows = [];
    for (const l of [0, 1, 2]) {
      const b = n(M.before[l]), a = n(M.after[l]), ng = n(M.noGlasses[l]), sg = n(M.single[l]), oh = n(M.oldHair[l]);
      rows.push(`LOD ${l}: before ${b.boxes} boxes + ${b.blobs} blobs, ${b.tris} tris; after ${a.boxes} + ${a.blobs}, ${a.tris} tris (${a.tris - b.tris >= 0 ? '+' : ''}${a.tris - b.tris}); glasses +${a.boxes - ng.boxes} boxes +${a.tris - ng.tris} tris; double-breasted ${a.boxes - sg.boxes >= 0 ? '+' : ''}${a.boxes - sg.boxes} boxes ${a.tris - sg.tris >= 0 ? '+' : ''}${a.tris - sg.tris} tris; gent cut vs the old hair ${a.boxes - oh.boxes >= 0 ? '+' : ''}${a.boxes - oh.boxes} boxes ${a.blobs - oh.blobs >= 0 ? '+' : ''}${a.blobs - oh.blobs} blobs ${a.tris - oh.tris >= 0 ? '+' : ''}${a.tris - oh.tris} tris`);
    }
    writeFileSync(path.join(OUT, 'counts.json'), JSON.stringify({ rows, budget: M.budget }, null, 1));
    for (const r of M.budget) expect(r.tris <= CAST_BUDGET[r.lod].tris && r.calls <= CAST_BUDGET[r.lod].calls && (r.lod === 0 || r.calls === 1), `LOD ${r.lod}: ${JSON.stringify(r)} over ${JSON.stringify(CAST_BUDGET[r.lod])}`);
    return rows.join(' | ') + ' | the person: ' + M.budget.map((r) => `LOD ${r.lod} ${r.tris} tris ${r.calls} call`).join(', ');
  });
  await check('chad look: no page errors (the figure page)', async () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
  await page.close();

  // ------------------------------------------------------------------ the portrait, in the game's menu and picker
  const file = path.join(ROOT, 'src/ui/assets/cast/chad.webp'), bytes = readFileSync(file);
  await check('chad look: the portrait file is new, 320 x 400 WebP like the other seven', async () => {
    const md5 = createHash('md5').update(bytes).digest('hex');
    const sizes = execFileSync('python3', ['-c', 'import sys,glob\nfrom PIL import Image\nfor f in sorted(glob.glob(sys.argv[1]+"/*.webp")):\n  im=Image.open(f); print(f.split("/")[-1], im.format, im.size[0], im.size[1])', path.dirname(file)]).toString().trim().split('\n');
    expect(!OLD_PORTRAIT_MD5.includes(md5), `chad.webp is an old one (${md5})`);
    // (black hair in it: of the rows above his brows, how much is the old hair's browns: 29% and 20% in the two before; the
    // gold frames below them have browns of their own)
    const brown = Number(execFileSync('python3', ['-c', 'import sys\nimport numpy as np\nfrom PIL import Image\na=np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(int)[:105]\nr,g,b=a[...,0],a[...,1],a[...,2]\nprint(((r-b>24)&(r<150)&(r>50)&(g<r-8)).mean())', file]).toString());
    expect(brown < 0.005, `${(brown * 100).toFixed(1)}% of the portrait above the brows is brown`);
    expect(sizes.length === 8 && sizes.every((l) => / WEBP 320 400$/.test(l)), sizes.join('; '));
    return `md5 ${md5} (were ${OLD_PORTRAIT_MD5.join(', ')}), ${bytes.length} bytes; brown pixels ${(brown * 100).toFixed(2)}% of it above the brows; ${sizes.join(', ')}`;
  });
  await check('chad look: the game\'s menu and the character picker show the new portrait (390 x 844, Chad on the pack\'s TEST switch)', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    await ctx.addInitScript((s) => { if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'day', weather: 'clear', handling: 0.35, character: 'chad', presentation: 'm', packTest: true });
    const g = await ctx.newPage();
    g.setDefaultTimeout(300000);
    const gerr = [];
    g.on('pageerror', (e) => gerr.push(String(e)));
    try {
      await g.goto(pathToFileURL(GAME).href);
      await g.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
      const want = bytes.toString('base64');
      const imgOf = (sel) => g.evaluate(async ([sel, want]) => {
        const i = document.querySelector(sel); if (!i) return null;
        await i.decode().catch(() => {});
        let same = i.src.startsWith('data:') ? i.src.split(',')[1] === want : null;
        if (same === null) { const b = await (await fetch(i.src)).arrayBuffer(); same = btoa(String.fromCharCode(...new Uint8Array(b))) === want; }
        return { w: i.naturalWidth, h: i.naturalHeight, same };
      }, [sel, want]);
      await g.waitForTimeout(1500);
      const menu = await imgOf('.mp-who-face img');
      await g.screenshot({ path: path.join(PICS, 'menu-390x844.png') });
      expect(menu && menu.w === 320 && menu.h === 400 && menu.same, `menu portrait ${JSON.stringify(menu)}`);
      await g.getByRole('button', { name: 'More', exact: true }).click();
      const more = await imgOf('.mp-more .cast-pick-btn img');
      await g.screenshot({ path: path.join(PICS, 'menu-more-390x844.png') });
      await g.locator('.mp-more .cast-pick-btn').click();
      await g.waitForFunction(() => window.__castStage?.id === 'chad', null, { timeout: 600000 });
      const card = await imgOf('.cast-card.pack img');
      await g.locator('.cast-card.pack').scrollIntoViewIfNeeded();
      await g.waitForTimeout(1500);
      await g.screenshot({ path: path.join(PICS, 'picker-390x844.png') });
      expect(card && card.w === 320 && card.h === 400 && card.same && more?.same, `picker card ${JSON.stringify(card)}, More entry ${JSON.stringify(more)}`);
      expect(gerr.length === 0, gerr.slice(0, 3).join(' | '));
      return `menu ${menu.w}x${menu.h} new file ${menu.same}; More entry ${more.same}; picker card ${card.same}; frames menu-390x844.png, menu-more-390x844.png, picker-390x844.png`;
    } finally { await ctx.close(); }
  });
} finally { await browser.close(); try { process.kill(-server.pid); } catch { server.kill(); } }
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
process.exit(failed.length ? 1 : 0);
