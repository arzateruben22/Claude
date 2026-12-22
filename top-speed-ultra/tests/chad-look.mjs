// Chad's look (owner-refs/briefs/chad-fans-2026-12-21.md, Part 1): sunglasses worn over the eyes, the suit
// double-breasted and buttoned, a gentleman's cut. Checks:
//   1. the sunglasses' lenses cover both of the decal's eyes (faces.ts DECALS.chad, read from the source, not from
//      figure.ts) at every level of detail, in the figure's own frame; and on screen, in a phone's third-person view at
//      1 m and at 4 m, both eyes' areas are the lens's dark
//   2. the suit: six buttons in two columns of three, below a short V (the front closed); peak lapels
//   3. the hair is the new style ('gent'); the old style 'chad' and the single-breasted suit are still in the code
//   4. the figure's boxes, blobs and triangles before (today's look, rebuilt from the same code) and after, at each level
//      of detail, each piece's share, and the cast's phone budget (tests/regression.mjs CAST_BUDGET) at LOD 0, 1, 2
//   5. the portrait file changed (320 x 400) and the game's menu and picker load it (dist/top-speed-ultra.html at 390 x
//      844); frames of both in control/onfoot/chad-fans-2026-12-21/look/
//   node tests/chad-look.mjs            (after npm run build; GAME_HTML=<file> to test another build)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html');
const PICS = path.join(ROOT, 'control', 'onfoot', 'chad-fans-2026-12-21', 'look');
const OUT = path.join(ROOT, 'tests', 'out', 'chad-look');
mkdirSync(PICS, { recursive: true }); mkdirSync(OUT, { recursive: true });
const CAST_BUDGET = { 0: { tris: 90000, calls: 24 }, 1: { tris: 14000, calls: 2 }, 2: { tris: 2500, calls: 1 } };
// today's portrait before the new look (git 94d461f12)
const OLD_PORTRAIT_MD5 = '3646d647e5c26212a0c8aa2d44b94cba';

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

  await check('chad look: the hair is the gentleman\'s cut (style "gent"); the old "chad" style still builds and is worn by nobody', async () => {
    expect(L.hair.style === 'gent' && L.hair.color === 0x6b4a34, JSON.stringify(L.hair));
    const spec = readFileSync(path.join(ROOT, 'src/onfoot/blocky/spec.ts'), 'utf8'), fig = readFileSync(path.join(ROOT, 'src/onfoot/blocky/figure.ts'), 'utf8');
    expect(/case 'chad':/.test(fig) && /case 'gent':/.test(fig) && !/style: 'chad'/.test(spec), 'the styles in figure.ts / the looks in spec.ts');
    const g = M.after[0].tris, c = M.oldHair[0].tris;
    expect(g !== c, `the two styles build the same (${g})`);
    return `gent and chad styles both build (LOD 0 figure ${g} / ${c} tris); no look in spec.ts wears 'chad'`;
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
    expect(md5 !== OLD_PORTRAIT_MD5, `chad.webp is today's (${md5})`);
    expect(sizes.length === 8 && sizes.every((l) => / WEBP 320 400$/.test(l)), sizes.join('; '));
    return `md5 ${md5} (was ${OLD_PORTRAIT_MD5}), ${bytes.length} bytes; ${sizes.join(', ')}`;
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
