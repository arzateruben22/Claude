// Requires the on-foot build. Run npx vite build --config src/onfoot/vite.sportsbar.config.ts first.
// Phase S1 checks for the sports bar's page (PROJECT_OC_SPORTS_BAR.md, "### S1:"). Drives dist/sportsbar/sportsbar.html
// (build it with `npx vite build --config src/onfoot/vite.sportsbar.config.ts`) in headless Chromium with SwiftShader
// through the window.__onfoot hooks, and prints PASS or FAIL with the numbers each check saw. Screenshots go in
// tests/out/sportsbar/; results are merged into tests/out/sportsbar/sportsbar-checks.json after every check.
//
//   node tests/sportsbar.mjs                          every group
//   node tests/sportsbar.mjs --only=data,walks         some groups: data, walks, seats, closed, honesty, cross,
//                                                      budgets, rates, shadows, cars, memory, shots, lot57, vv,
//                                                      hdsafe (2026-12-09: HD and Ultra on an emulated iPhone, the
//                                                      render guard's step-down),
//                                                      seamless (2026-12-08: the phone HUD, the chat bubbles, the
//                                                      back door's guard and the ID card, free text),
//                                                      vvsettings (2026-12-08: the settings sheet, the 1st | 3rd
//                                                      switch; shots in tests/out/vv-settings/), steady (the steady
//                                                      crowd: 60 ± 8 over 30 sim minutes, crowdTarget's rule)
//                                                      (vv: Vega & Vinnie's, 2026-11-16: the name, the patio's size,
//                                                      the walk out to your car, the Car button, a lost context)
//   node tests/sportsbar.mjs --walks=1000             how many random walks (default 1000)
//   node tests/sportsbar.mjs --tag=r2                 a suffix for every screenshot's name (s1-...-r2.png), so a
//                                                      repair's shots sit beside the round they replace
//
// One browser at a time (this machine is shared by ten workflows). Frames here take seconds: be patient.
import { venueBrowser } from './venue-browser.mjs';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PAGE = process.env.BAR_HTML ? path.resolve(process.env.BAR_HTML) : path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html');   // BAR_HTML: test another build (a frozen copy, while dist is rebuilt)
const OUT = path.join(ROOT, 'tests', 'out', 'sportsbar');
const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const WALKS = Number((process.argv.find((a) => a.startsWith('--walks=')) ?? '--walks=1000').slice(8));
const PRESETS = (process.argv.find((a) => a.startsWith('--presets=')) ?? '--presets=low,high,ultra').slice(10).split(',');
const TAG = (process.argv.find((a) => a.startsWith('--tag=')) ?? '--tag=').slice(6);
/** a screenshot's file name with the run's tag: s1-door-noon.png, or s1-door-noon-r2.png with --tag=r2 */
const png = (base) => (TAG ? `${base}-${TAG}.png` : `${base}.png`);
const want = (g) => !only.length || only.includes(g);
if (!existsSync(PAGE)) { console.error('Requires the on-foot build. Run npx vite build --config src/onfoot/vite.sportsbar.config.ts first.', PAGE); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const results = [], summary = {};
const CHECKS = path.join(OUT, 'sportsbar-checks.json');
function save() {
  let old = { results: [], summary: {} };
  try { old = JSON.parse(readFileSync(CHECKS, 'utf8')); } catch { /* first run */ }
  const byName = new Map((old.results ?? []).map((r) => [r.name, r]));
  for (const r of results) byName.set(r.name, r);
  writeFileSync(CHECKS, JSON.stringify({ when: new Date().toISOString(), results: [...byName.values()], summary: { ...(old.summary ?? {}), ...summary } }, null, 1));
}
async function check(name, fn) {
  const t0 = Date.now();
  try { const note = (await fn()) ?? ''; results.push({ name, ok: true, note, when: new Date().toISOString() }); console.log(`  PASS  ${name}  ${note}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`); }
  catch (e) { results.push({ name, ok: false, note: e.message, when: new Date().toISOString() }); console.log(`  FAIL  ${name}  ${e.message}`); }
  save();
}
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };
const T = 2400000;

let browser = null;
async function open(size, query, touch = false, init = null) {
  if (!browser || !browser.isConnected()) browser = await venueBrowser();
  const ctx = await browser.newContext(touch ? { viewport: { width: size[0], height: size[1] }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: size[0], height: size[1] } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(T);
  if (init) await page.addInitScript(init);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const t0 = Date.now();
  await page.goto(pathToFileURL(PAGE).href + '?' + query);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: T, polling: 500 });
  const err = await page.evaluate(() => window.__onfootError ?? null);
  if (err) errors.push('boot: ' + err);
  return { ctx, page, errors, bootS: Math.round((Date.now() - t0) / 1000) };
}
const closeAll = async () => { await browser?.close().catch(() => {}); browser = null; };
const frames = async (page, n = 2) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: T, polling: 200 }); };
async function shot(page, name) { await frames(page, 1); await page.screenshot({ path: path.join(OUT, name), timeout: 900000 }); return name; }
// Door and pose albums need two actual draws (the settle frame and shot).
// Let the page count both, then keep that exact frame for screenshot and
// visibility inspection. A slow readback no longer advances the crowd.
async function capturePose(page, name) {
  await page.evaluate(async (timeout) => {
    const o = window.__onfoot, frame = o.frames + 2, start = performance.now();
    o.freeze(false);
    while (o.frames < frame) {
      if (performance.now() - start > timeout) throw Error('Timed out rendering the pose');
      await new Promise(requestAnimationFrame);
    }
    o.freeze(true);
  }, T);
  await page.screenshot({ path: path.join(OUT, name), timeout: 900000 });
}
const H = (page, js) => page.evaluate(js);
const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n));

// ------------------------------------------------------------------------------------------------ geometry helpers
const segDist = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
const inPolyP = (x, z, P) => { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
const cross2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segsCross = (a, b, c, d) => cross2(a, b, c) * cross2(a, b, d) < 0 && cross2(c, d, a) * cross2(c, d, b) < 0;
/** the distance between two polygons (0 when they overlap) */
function polyDist(P, Q) {
  for (const p of P) if (inPolyP(p[0], p[1], Q)) return 0;
  for (const q of Q) if (inPolyP(q[0], q[1], P)) return 0;
  let d = Infinity;
  for (let i = 0; i < P.length; i++) for (let j = 0; j < Q.length; j++) {
    const a = P[i], b = P[(i + 1) % P.length], c = Q[j], e = Q[(j + 1) % Q.length];
    if (segsCross(a, b, c, e)) return 0;
    d = Math.min(d, segDist(a[0], a[1], c[0], c[1], e[0], e[1]), segDist(b[0], b[1], c[0], c[1], e[0], e[1]), segDist(c[0], c[1], a[0], a[1], b[0], b[1]), segDist(e[0], e[1], a[0], a[1], b[0], b[1]));
  }
  return d;
}
const fd = (d, s) => [d * -0.932 + s * 0.362, d * 0.362 + s * 0.932];
const rectFD = (d0, d1, s0, s1) => [fd(d0, s0), fd(d1, s0), fd(d1, s1), fd(d0, s1)];
const boxR = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
/** the overlap area of two axis-aligned boxes */
const boxOverlap = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[2], b[2]));
/** a circle and a box overlap by more than a sliver */
const circBox = (u, v, r, b) => { const qx = Math.max(b[0], Math.min(b[1], u)), qz = Math.max(b[2], Math.min(b[3], v)); return Math.hypot(u - qx, v - qz) < r - 0.01; };
/** a circle inside a convex polygon (with tolerance) */
const circIn = (u, v, r, P) => inPolyP(u, v, P) && P.every((p, i) => segDist(u, v, p[0], p[1], P[(i + 1) % P.length][0], P[(i + 1) % P.length][1]) >= r - 1e-3);

// ------------------------------------------------------------------------------------------------ data: frame, sets, front, zones, walking
if (want('data')) {
  console.log('data: 1280x720, HD, Saturday 12:00');
  const { ctx, page, errors, bootS } = await open([1280, 720], 'quality=high&day=Sat&hour=12&hint=0');
  await check('data: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); return `boot ${bootS} s`; });
  await check('data: the frame matches the building-frame table to 0.1 m, and the bar\'s point lands inside our unit', async () => {
    const f = await H(page, 'window.__onfoot.frame()'); summary.frame = f;
    expect(f.check.worst <= 0.1, `worst ${f.check.worst} m: ${JSON.stringify(f.check.points)}`);
    expect(f.check.pointInUnit, 'the point is outside the unit');
    return `O (${f.O.map((v) => v.toFixed(2))}), A (${f.A.map((v) => v.toFixed(4))}), B (${f.B.map((v) => v.toFixed(4))}); worst ${f.check.worst} m over ${f.check.points.length} points; the point in the unit`;
  });
  const S = await H(page, 'window.__onfoot.streetSets()');
  execFileSync('python3', [path.join(ROOT, 'tools/anaheim/sportsbar_sets.py'), '--json', path.join(OUT, 'sets.json')], { stdio: 'ignore' });
  const want_ = JSON.parse(readFileSync(path.join(OUT, 'sets.json'), 'utf8'));
  summary.sets = { counts: S.counts, nearMeshes: S.nearMeshes, farMeshes: S.farMeshes, streams: S.streams };
  await check('data: the built near set holds exactly the features sportsbar_sets.py lists as near, and the far set the rest', async () => {
    const diffs = [];
    for (const [layer, w] of Object.entries(want_.sets)) {
      const got = new Set(S.nearIds[layer]), exp = new Set(w.near);
      const extra = [...got].filter((i) => !exp.has(i)), missing = [...exp].filter((i) => !got.has(i));
      if (extra.length || missing.length) diffs.push(`${layer}: built near but not listed ${JSON.stringify(extra)}, listed but not built ${JSON.stringify(missing)}`);
      const fg = new Set(S.farIds[layer]); if (fg.size !== w.far.length || w.far.some((i) => !fg.has(i))) diffs.push(`${layer}: the far set differs`);
    }
    expect(!diffs.length, diffs.join(' | '));
    for (const id of [560, 362, 222, 358, 438, 136, 137, 141]) expect(S.nearIds.streets.includes(id), `seg ${id} not near`);
    for (const id of [24, 26, 411]) expect(S.nearIds.buildings.includes(id), `bld ${id} not near`);
    const fc = S.counts.far; expect(fc.streets === 554 && fc.buildings === 417 && fc['infrastructure shapes'] === 172 && fc['land use'] === 67 && fc.water === 18, `far counts ${JSON.stringify(fc)}`);
    return Object.entries(S.counts.near).map(([k, v]) => `${k} ${v}/${S.counts.far[k]}`).join(', ') + ' (near/far)';
  });
  await check('data: the near batches come to at most 14 calls at HD, the far set\'s simple batches to 4', async () => {
    expect(S.nearMeshes.length + 2 <= 14, `near: ${S.nearMeshes.length} batches + 2 stream meshes: ${S.nearMeshes.join(', ')}`);
    expect(S.farMode === 'simple' && S.farMeshes.length <= 4, `far (${S.farMode}): ${S.farMeshes.join(', ')}`);
    return `near ${S.nearMeshes.length} batches (${S.nearMeshes.join(', ')}) + 2 stream meshes; far simple ${S.farMeshes.length} (${S.farMeshes.join(', ')})`;
  });
  await check('data: the light streams run only on the five near carriageway pieces, at their drawn height', async () => {
    const st = S.streams;
    expect(st.paths.length === 2, `paths ${st.paths.length}`);
    const B = await H(page, 'window.__onfoot.bridges()');
    const hmax = Math.max(...[560, 362, 222, 358, 438].map((id) => B.heights[id].hMax));
    expect(st.paths.every((p) => p.yMax <= 7.6 + 0.6 + 0.01 && p.yMin >= 0.59), JSON.stringify(st.paths));
    return `northbound 560 into 362 (${st.paths[0].length} m) and southbound 222 into 358 into 438 (${st.paths[1].length} m); lamps ${st.paths.map((p) => `${p.yMin} to ${p.yMax} m`).join(' and ')} up (the decks' 7.6 m + 0.6 m; carriageways reach ${hmax} m)`;
  });
  const B = await H(page, 'window.__onfoot.bridges()'); summary.bridges = B;
  await check('data: the I-5 is drawn: five near carriageway pieces 14 m and seven near links 8 m, nonzero area', async () => {
    const drawn = new Map(S.drawn.map((d) => [d.id, d]));
    const bad = [];
    for (const id of [560, 362, 222, 358, 438]) { const d = drawn.get(id); if (!d || d.w !== 14 || d.area <= 0) bad.push(`${id}: ${JSON.stringify(d)}`); }
    for (const id of [360, 361, 365, 424, 425, 561, 562]) { const d = drawn.get(id); if (!d || d.w !== 8 || d.area <= 0) bad.push(`${id}: ${JSON.stringify(d)}`); }
    expect(!bad.length, bad.join(' | '));
    return [560, 362, 222, 358, 438, 360, 361, 365, 424, 425, 561, 562].map((id) => `${id} ${drawn.get(id).w} m x ${Math.round(drawn.get(id).area / drawn.get(id).w)} m`).join(', ');
  });
  await check('data: the bridge rule: decks at 7.6 m, piers every 28 m except over drawn ribbons (none meets one), one height per connector, crossings clear', async () => {
    expect(B.leftOut === want_.piers.leftOut && B.leftOutNear === want_.piers.leftOutNear, `left out ${B.leftOut} (${B.leftOutNear} near); the script: ${want_.piers.leftOut} (${want_.piers.leftOutNear})`);
    expect(B.piers + B.leftOut === want_.piers.placed, `placed ${B.piers} + ${B.leftOut} vs ${want_.piers.placed}`);
    expect(B.meets === 0, `${B.meets} built piers meet a drawn ribbon beneath`);
    expect(B.connectors.worst < 0.01, `a connector has ${B.connectors.worst} m between its pieces`);
    for (const id of [222, 358, 438, 560]) if (B.heights[id].br.length) expect(Math.abs(B.heights[id].onSpan - 7.6) < 1e-6, `${id} on its span at ${B.heights[id].onSpan}`);
    const X = await H(page, 'window.__onfoot.crossings()'); summary.crossings = X;
    expect(!X.tight.length && X.tunnels === want_.tunnelled, `tight ${JSON.stringify(X.tight)}, tunnels ${X.tunnels} vs ${want_.tunnelled}`);
    return `${B.piers} piers built (${B.piersNear} near), ${B.leftOut} left out (${B.leftOutNear} near) over ${B.under.join(', ')}; ${B.connectors.connectors} connectors, worst spread ${B.connectors.worst} m; ${X.crossings} crossings without a junction all clear 5.5 m or are in tunnels (${X.tunnels})`;
  });
  await check('data: the 6 street trees (palms; the 4 shade trees gone since 2026-12-08) at the script\'s spots, each in the near set, at most 4 calls', async () => {
    const t = await H(page, 'window.__onfoot.trees()'), v = await H(page, 'window.__onfoot.vis()');
    expect(t.length === 6 && t.every((x) => x.kind === 'palm'), JSON.stringify(t));
    const worst = Math.max(...want_.trees.map((w, i) => Math.hypot(w.frame[0] - t[i].frame[0], w.frame[1] - t[i].frame[1])));
    expect(worst < 0.06, `trees off the script's spots by ${worst} m`);
    expect(v.trees.length <= 4 && v.trees.filter((m) => /trunks/.test(m.name)).reduce((a, m) => a + m.instances, 0) === 6, JSON.stringify(v.trees));
    return `6 palms within ${worst.toFixed(3)} m of the script's spots, in ${v.trees.length} instanced meshes (${v.trees.map((m) => `${m.name} ${m.instances}`).join(', ')})`;
  });
  const lay = await H(page, 'window.__onfoot.layout()'); summary.layout = { fillBias: lay.fillBias, stalls: lay.stalls.length };
  await check('data: the front fits: walk, ramp and flares, bikes, planters, patio and fence, the storefront\'s walk each 0.4 m or more from aisle 416\'s ribbon; the ribbon 3.5 m or more from building 61', async () => {
    const rib = lay.aisle416.ribbon, d = {};
    d.walk = polyDist(rectFD(0, 3.3, -0.5, 18.2), rib);
    d.ramp = polyDist(rectFD(1.5, 3.3, 7.55, 10.35), rib);
    d.bikes = polyDist(rectFD(1.9, 2.9, 12.5, 15.5), rib);
    d.planter1 = polyDist(rectFD(2.1, 2.7, 2.5, 3.7), rib); d.planter2 = polyDist(rectFD(2.1, 2.7, 16.4, 17.6), rib);
    // (2026-12-09, the mirror: the patio u 12.47 to 29.95 west of the storefront, the walk u 9.0 to 12.0 to v -7.8, and the
    // apron from its foot to the patio gate; they were u 1.95 to 19.58 and u 20.0 to 23.4 to v -7.0)
    d.patio = polyDist(boxR(12.42, 30.0, -5.55, 0.3), rib);   // (the patio ran to u 27 from 2026-11-16; to u 19.5 since 2026-12-08, 30% shorter)
    d.storefrontWalk = polyDist(boxR(9.0, 12.0, -7.8, 0.3), rib);   // (2026-12-08, the storefront: the walk from the drive to the main door)
    d.apron = polyDist(boxR(11.95, 14.9, -7.3, -5.9), rib);
    d.building = polyDist(lay.building.host, rib);
    const bad = Object.entries(d).filter(([k, v]) => (k === 'building' ? v < 3.5 : v < 0.4));
    expect(!bad.length, JSON.stringify(d));
    return Object.entries(d).map(([k, v]) => `${k} ${v.toFixed(2)} m`).join(', ');
  });
  await check('data: every interior zone and slot lies inside the walls\' inner faces, every patio zone and seat inside the patio fence', async () => {
    const inner = lay.building.unitInner, bad = [];
    const wallV = (u) => { const a = lay.building.unitOuter[0], b = lay.building.unitOuter[1]; return a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]); };
    for (const z of lay.zones) if (![[z.u0, z.v0], [z.u1, z.v0], [z.u1, z.v1], [z.u0, z.v1]].every(([u, v]) => inPolyP(u, v, inner) || inner.some((p, i) => segDist(u, v, p[0], p[1], inner[(i + 1) % 4][0], inner[(i + 1) % 4][1]) < 1e-3))) bad.push(`zone ${z.id}`);
    // (2026-12-09, the mirror: the patio's inner faces at u 12.52 and 29.9; 2.05 and 19.48 before)
    for (const z of lay.patio.zones) if (z.u0 < 12.52 - 1e-6 || z.u1 > 29.9 + 1e-6 || z.v0 < -5.45 - 1e-6 || z.v1 > wallV(z.u0) + 1e-6 || z.v1 > wallV(z.u1) + 1e-6) bad.push(`patio zone ${z.id}`);
    const pz = new Set(lay.patio.zones.map((z) => z.id));
    for (const s of lay.slots) {
      const patio = s.at[1] < 0.2 && (pz.has(s.zone) || s.zone === '');
      if (patio) { if (s.at[0] - s.r < 12.52 - 1e-3 || s.at[0] + s.r > 29.9 + 1e-3 || s.at[1] - s.r < -5.45 - 1e-3 || s.at[1] + s.r > wallV(s.at[0]) + 1e-3) bad.push(`patio slot ${s.id}`); }
      else if (!circIn(s.at[0], s.at[1], s.r, inner)) bad.push(`slot ${s.id}`);
    }
    expect(!bad.length, bad.join(', '));
    return `${lay.zones.length} zones and ${lay.slots.filter((s) => s.at[1] >= 0.2).length} slots inside, ${lay.patio.zones.length} patio zones and ${lay.slots.filter((s) => s.at[1] < 0.2).length} patio slots inside the fence`;
  });
  await check('data: nothing overlaps: zones, slots (radii 0.45 and 0.3 m) and the object colliders, each in its own zone only', async () => {
    const bad = [], zones = [...lay.zones, ...lay.patio.zones];
    for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) { const a = zones[i], b = zones[j]; if (boxOverlap([a.u0, a.u1, a.v0, a.v1], [b.u0, b.u1, b.v0, b.v1]) > 1e-4) bad.push(`zones ${a.id} and ${b.id}`); }
    const S2 = lay.slots;
    for (let i = 0; i < S2.length; i++) for (let j = i + 1; j < S2.length; j++) {
      const a = S2[i], b = S2[j]; if (a.group && a.group === b.group) continue;
      const d = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]); if (d < a.r + b.r - 1e-3) bad.push(`slots ${a.id} and ${b.id} (${d.toFixed(3)} m)`);
    }
    for (const s of S2) for (const z of zones) if (z.id !== s.zone && circBox(s.at[0], s.at[1], s.r, [z.u0, z.u1, z.v0, z.v1])) bad.push(`slot ${s.id} in ${z.id}`);
    for (const c of lay.furniture) for (const z of zones) {
      if (z.id === c.zone) continue;
      const zb = [z.u0, z.u1, z.v0, z.v1];
      const hit = c.k === 'box' ? boxOverlap(c.b, zb) > 1e-4 : c.k === 'circ' ? circBox(c.c[0], c.c[1], c.c[2], zb) : polyDist(c.p, boxR(...zb)) === 0 && boxOverlap([Math.min(...c.p.map((p) => p[0])), Math.max(...c.p.map((p) => p[0])), Math.min(...c.p.map((p) => p[1])), Math.max(...c.p.map((p) => p[1]))], zb) > 1e-4;
      if (hit) bad.push(`${c.tag} of ${c.zone || 'none'} in ${z.id}`);
    }
    const thrower = S2.find((s) => s.id === 'shuffleboard thrower'), stool = S2.find((s) => s.id === 'rail stool v 2.9');
    const dTs = Math.hypot(thrower.at[0] - stool.at[0], thrower.at[1] - stool.at[1]);
    expect(dTs >= 1.58, `the thrower is ${dTs} m from the first stool`);
    expect(!bad.length, bad.slice(0, 12).join(' | '));
    return `${zones.length} zones, ${S2.length} slots (${S2.filter((s) => s.r === 0.45).length} seats), ${lay.furniture.length} object colliders: no overlaps; the thrower ${dTs.toFixed(2)} m from the south rail's first stool`;
  });
  await check('data: walking on the real grid: every stand point within 0.6 m of a reachable cell, H reached, the lane and the flap unreachable (also with only the colliders closing them)', async () => {
    const w = await H(page, 'window.__onfoot.walkTest(0.6)'); summary.walkTest = w;
    expect(!w.bad.length, `${w.bad.length} beyond 0.6 m: ${JSON.stringify(w.bad.slice(0, 6))}`);
    expect(w.handoff <= 0.6, `H ${w.handoff} m from a reachable cell`);
    expect(w.laneCells === 0 && w.laneCellsWithLaneInRegion === 0, `lane cells reached: ${w.laneCells} (cut), ${w.laneCellsWithLaneInRegion} (in the region)`);
    return `${w.slots} stand points, worst ${w.worst[0].d} m (${w.worst[0].id}); H ${w.handoff} m; ${w.reached} cells reached, none in the lane or the flap either way; grid at game (${w.offset.x0.toFixed(2)}, ${w.offset.z0.toFixed(2)})`;
  });
  await check('data: the bartenders\' lane path: a body moved end to end clears every collider but the gate by 0 m or more', async () => {
    const r = await H(page, 'window.__onfoot.laneWalk()'); summary.lane = r;
    expect(r.clearance >= 0, `${r.clearance} m from ${r.by} at ${r.at}`);
    // (2026-12-08, the bar across the west end: 11.2 m down the counter, 1.325 m out through the flap, 2.4 m on to H;
    // 16.3 m while the bar ran along u)
    expect(Math.abs(r.length - 14.925) < 0.05, `length ${r.length}`);
    return `${r.length} m, least clearance ${r.clearance} m (${r.by} at frame ${r.at.map((v) => v.toFixed(2))})`;
  });
  await check('data: the player walking at the gate, the counter\'s ends and the flap never gets into the lane', async () => {
    // (2026-12-08, the bar across the west end: the flap at u 27.15, v 3.7 to 4.5, the counter's south end at v 4.5, the
    // partition at v 3.6; each walk heads west (+u) from (u, v), turned by the last number)
    const lane = lay.lane, starts = [[26.3, 4.1, 0], [26.3, 4.1, 20], [26.3, 4.1, -20], [26.3, 5.0, 30], [26.3, 3.3, 30], [26.3, 9.0, 0], [26.3, 15.3, 30]];
    let points = 0; const bad = [];
    for (const [u, v, turn] of starts) {
      const r = await H(page, `(() => { const o = window.__onfoot, f = o.frame(), O = f.O, A = f.A, B = f.B;
        const g = (u, v) => [O[0] + u * A[0] + v * B[0], O[1] + u * A[1] + v * B[1]];
        const s = g(${u}, ${v}); o.go(s[0], s[1]);
        const t = g(${u} + 4, ${v}), yaw = Math.atan2(t[0] - s[0], t[1] - s[1]) * 180 / Math.PI + ${turn};
        o.look(yaw, 0); const w = o.walk(0, 1, 4); const pts = [];
        for (let i = 0; i < w.path.length; i += 2) { const dx = w.path[i] - O[0], dz = w.path[i + 1] - O[1]; pts.push([dx * A[0] + dz * A[1], dx * B[0] + dz * B[1]]); }
        return pts; })()`);
      points += r.length;
      for (const p of r) if (lane.some((L) => inPolyP(p[0], p[1], L))) { bad.push(`from (${u}, ${v}) at (${p.map((x) => x.toFixed(2))})`); break; }
    }
    expect(!bad.length, bad.join(' | '));
    return `${starts.length} walks into the counter's ends, the gate and the flap (${points} positions): none in the lane`;
  });
  // (owner, 2026-12-08 ~7:50 PM PT: "reduce the parking lot size by 30%") 55 stalls before (the rule read 55 to 62); the
  // lot cut at LOT_CUT_X leaves 47
  await check('data: the courtyard stalls: 45 to 49 (55 before the lot was cut 30%), every one facing 0 or pi; the fill bias recomputed from L6\'s rule', async () => {
    expect(lay.stalls.length >= 45 && lay.stalls.length <= 49, `${lay.stalls.length} stalls`);
    expect(lay.stalls.every((s) => Math.abs(s.face) < 1e-9 || Math.abs(s.face - Math.PI) < 1e-9), 'a stall not facing 0 or pi');
    const y = await H(page, 'window.__onfoot.yourCar()'), mine = lay.stalls.find((s) => s.mine);
    return `${lay.stalls.length} stalls in 4 rows; yours at (${mine.x}, ${mine.z}), its door (${y.door.x}, ${y.door.z}), the spawn (${y.spawn.x}, ${y.spawn.z}); fill bias ${lay.fillBias}`;
  });
  await check('data: the lot 30% smaller (owner, 2026-12-08): the lot as drawn and walked is 69-71% of the mapped lot, the bed the rest; no stall, parked car or lot pole west of the cut; the accessible stalls (3 by the back door, 2 by the strip corner) and your stall kept', async () => {
    const a = await H(page, 'window.__onfoot.areas()'), o = await H(page, 'window.__onfoot.outside()'), f = await H(page, 'window.__onfoot.frame()');
    const share = a.lot / a.lotMapped;
    expect(share >= 0.69 && share <= 0.71 && Math.abs(a.lot + a.lotBed - a.lotMapped) < 1, `lot ${a.lot} m2 of ${a.lotMapped} (${(share * 100).toFixed(1)}%), bed ${a.lotBed}`);
    const CUT = -6640, west = lay.stalls.filter((st) => st.x - 1.375 < CUT + 1.2 - 1e-6);
    expect(!west.length, `stalls west of the cut: ${JSON.stringify(west.slice(0, 3))}`);
    const cars = (await H(page, 'window.__onfoot.parkedColliders()')).filter((c) => c.ax + f.O[0] < CUT);
    expect(!cars.length, `${cars.length} parked cars west of the cut`);
    // (the lot's light poles: r 0.3, in the courtyard's box west of the cut; the street's poles past the strip are not the lot's)
    const poles = (await H(page, 'window.__onfoot.colliders()')).filter((c) => c.tag === 'pole' && c.k === 'circ' && c.r >= 0.25 && c.x < CUT && c.x > -6666 && c.z < -9355 && c.z > -9405);
    expect(!poles.length, `poles west of the cut: ${JSON.stringify(poles)}`);
    expect(o.adaStalls.length === 5, `accessible stalls ${o.adaStalls.length}`);
    return `lot ${a.lot} m2 of the mapped ${a.lotMapped} m2 (${(share * 100).toFixed(1)}%; ${(100 - share * 100).toFixed(1)}% smaller), the bed ${a.lotBed} m2; ${a.stalls} stalls (55 before); accessible stalls ${o.adaStalls.map((s) => `(${s.x}, ${s.z})`).join(' ')}`;
  });
  // the darts: S1 put each board's face inside its black backboard's box, so the zone showed three black rectangles
  // (2026-12-08, two doors: the boards 8.4/10.1/11.8 to 9.5/11.05/12.6, clear of the back door)
  await check('data: the darts: a ray from each oche point at bullseye height meets the board\'s face (bar-signs) before any painted box', async () => {
    const r = await H(page, `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]];
      return [9.5, 11.05, 12.6].map((u) => { const a = g(u, 13.38), b = g(u, 16.3); return { u, hits: o.rayHits(a[0], 0.15 + 1.73, a[1], b[0], 0.15 + 1.73, b[1]).slice(0, 3) }; }); })()`);
    summary.darts = r;
    const bad = r.filter((x) => !x.hits.length || x.hits[0].name !== 'bar-signs');
    expect(!bad.length, JSON.stringify(bad));
    return r.map((x) => `u ${x.u}: ${x.hits.map((h2) => `${h2.name} ${h2.d} m`).join(', ')}`).join('; ');
  });
  // tap to go from the customer side: S1 snapped a tap on the back bar or a bar screen to the courtyard beyond the
  // north wall, and walked you out of the front door and round the building
  await check('data: tap to go from the customer side: taps on the back bar and on the bar screens snap within 4 m and end inside, within 1.5 m of the counter\'s customer edge', async () => {
    const r = await H(page, `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]], out = [];
      // (2026-12-08, the bar across the west end: the bottle wall at u 29.52, the bar screens on the party wall)
      for (const [what, from, tu, tv, ty] of [['the bottle wall', [25.5, 6.0], 29.52, 6.0, 1.75], ['the bottle wall', [25.5, 13.5], 29.52, 13.5, 1.58], ['the bottle wall, at an angle', [21, 11.9], 29.52, 13.5, 1.75], ['a bar screen', [25.5, 4.75], 29.78, 4.75, 2.95], ['a bar screen', [25.5, 12.7], 29.78, 12.7, 2.95], ['a bar screen', [25.5, 14.6], 29.78, 14.6, 2.95], ['the counter top', [25.5, 10], 27.5, 10, 1.22]]) {
        o.view('first'); const p = g(from[0], from[1]); o.go(p[0], p[1]); const t = g(tu, tv); const tap = o.tapLook(t[0], ty, t[1]); o.sim(40, true); const e = o.pos();
        const dv = Math.max(4.5 - e.v, 0, e.v - 15.9), du = Math.abs(e.u - 27.15);
        out.push({ what, from, hit: tap.hit, snap: tap.snap, end: [e.u, e.v], indoors: e.indoors, fromEdge: +Math.hypot(du, dv).toFixed(3), customerSide: e.u < 27.15 }); }
      return out; })()`);
    summary.tapBar = r;
    // the rule: the nearest free cell inside, within 4 m of the tapped point (the review's 3 m refused three of these
    // seven taps: the tapped points lie 3.09 to 3.25 m from the nearest free cell on the customer side)
    const bad = r.filter((x) => !x.indoors || x.fromEdge > 1.5 || !x.customerSide || (x.snap && !(x.snap.d >= 0 && x.snap.d <= 4)));
    expect(!bad.length, JSON.stringify(bad));
    return r.map((x) => `${x.what} from (${x.from}): hit ${x.hit?.name ?? '-'}, ${x.snap ? `snapped ${x.snap.d} m` : 'no snap'}, ended at (${x.end.map((v) => v.toFixed(2))}) inside, ${x.fromEdge} m from the edge`).join('; ');
  });
  // the streets at every preset (night, so the light streams run): both I-5 chains carry lights, and all the streets
  // as built are within their allocation row
  const perPreset = {};
  for (const q of PRESETS) {
    await H(page, `(() => { const o = window.__onfoot; o.setQuality('${q}'); o.setClock('Sat', 21); o.pose('patio'); })()`);
    await frames(page, 2);
    perPreset[q] = await H(page, '(() => { const o = window.__onfoot; return { sets: o.streetSets(), built: o.streetBuilt() }; })()');
  }
  summary.streetsByPreset = Object.fromEntries(Object.entries(perPreset).map(([q, x]) => [q, { streams: x.sets.streams, built: x.built }]));
  await check(`data: the light streams at ${PRESETS.join(', ')}: both I-5 carriageways carry the preset's cars, shared by length`, async () => {
    const notes = [];
    for (const [q, x] of Object.entries(perPreset)) {
      const st = x.sets.streams, want = { low: 100, high: 200, hd: 200, ultra: 400 }[q];
      // (S4's second repair: a pair of lamps a car, white heads toward you or red tails going away: 2 lamps a car in all)
      expect(st.cars === want && st.head + st.tail === 2 * want && st.head % 2 === 0, `${q}: ${st.head}/${st.tail} lamps drawn, ${st.cars} wanted ${want}`);
      expect(st.perPath.length === 2 && st.perPath.every((n) => n > 0) && st.perPath[0] + st.perPath[1] === want, `${q}: per chain ${st.perPath}`);
      const share = st.perPath[0] / want, byLength = st.paths[0].length / (st.paths[0].length + st.paths[1].length);
      expect(Math.abs(share - byLength) < 0.02, `${q}: northbound ${share.toFixed(3)} of the cars, ${byLength.toFixed(3)} of the length`);
      notes.push(`${q}: ${want} cars, northbound ${st.perPath[0]} and southbound ${st.perPath[1]}`);
    }
    return notes.join('; ') + ` (the chains ${perPreset[PRESETS[0]].sets.streams.paths.map((p) => p.length + ' m').join(' and ')})`;
  });
  await check(`data: all the streets as built within their row at ${PRESETS.join(', ')} (and the near set within its own)`, async () => {
    const notes = [];
    for (const [q, x] of Object.entries(perPreset)) {
      const b = x.built, [ac, at] = b.alloc.streets, [nc, nt] = b.alloc.near;
      expect(b.all.calls <= ac && b.all.tris <= at, `${q}: all the streets ${b.all.calls}/${fmt(b.all.tris)} > ${ac}/${fmt(at)}`);
      expect(b.near.calls <= nc && b.near.tris <= nt, `${q}: the near set ${b.near.calls}/${fmt(b.near.tris)} > ${nc}/${fmt(nt)}`);
      notes.push(`${q}: all ${b.all.calls}/${fmt(b.all.tris)} of ${ac}/${fmt(at)} (near ${b.near.calls}/${fmt(b.near.tris)} of ${nc}/${fmt(nt)}, far ${b.far.calls}/${fmt(b.far.tris)})`);
    }
    return notes.join('; ');
  });
  await ctx.close().catch(() => {});
}

// ------------------------------------------------------------------------------------------------ random walks
if (want('walks')) {
  console.log(`random walks: ${WALKS}`);
  const { ctx, page, errors } = await open([640, 360], 'quality=low&day=Sat&hour=12&hint=0');
  await check('walks: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); });
  await H(page, 'window.__onfoot.freeze(true)');
  const cols = await H(page, 'window.__onfoot.colliders()'), region = await H(page, 'window.__onfoot.region()');
  const starts = await H(page, `window.__onfoot.randomFree(${WALKS * 2}, 5758)`);
  // Lot 57's step keeps the body's centre at least RADIUS - 0.02 m from everything (it stays put otherwise), so the
  // checker allows that 2 cm and 0.1 mm of floating point, no more
  const R = 0.3, TOL = 0.02, C = 4, hash = new Map(), key = (i, j) => i * 100003 + j;
  const bboxOf = (c) => c.k === 'circ' ? [c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r] : c.k === 'seg' ? [Math.min(c.ax, c.bx) - c.r, Math.min(c.az, c.bz) - c.r, Math.max(c.ax, c.bx) + c.r, Math.max(c.az, c.bz) + c.r]
    : (() => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < c.pts.length; i += 2) { x0 = Math.min(x0, c.pts[i]); x1 = Math.max(x1, c.pts[i]); z0 = Math.min(z0, c.pts[i + 1]); z1 = Math.max(z1, c.pts[i + 1]); } return [x0, z0, x1, z1]; })();
  cols.forEach((c, n) => { const [x0, z0, x1, z1] = bboxOf(c); for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const k = key(i, j); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(n); } });
  const nearby = (x0, z0, x1, z1) => { const s = new Set(); for (let i = Math.floor((x0 - 1) / C); i <= Math.floor((x1 + 1) / C); i++) for (let j = Math.floor((z0 - 1) / C); j <= Math.floor((z1 + 1) / C); j++) for (const n of hash.get(key(i, j)) ?? []) s.add(n); return [...s].map((n) => cols[n]); };
  const inPoly = (x, z, P) => { let ins = false; for (let i = 0, j = P.length / 2 - 1; i < P.length / 2; j = i++) { const xi = P[i * 2], zi = P[i * 2 + 1], xj = P[j * 2], zj = P[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
  const sdist = (c, x, z) => {
    if (c.k === 'circ') return Math.hypot(x - c.x, z - c.z) - c.r;
    if (c.k === 'seg') return segDist(x, z, c.ax, c.az, c.bx, c.bz) - c.r;
    let d = Infinity; const P = c.pts, n = P.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) d = Math.min(d, segDist(x, z, P[j * 2], P[j * 2 + 1], P[i * 2], P[i * 2 + 1]));
    return inPoly(x, z, P) ? -d : d;
  };
  const crossL = (ax, az, bx, bz, cx, cz, dx, dz) => segsCross([ax, az], [bx, bz], [cx, cz], [dx, dz]);
  const rows = region.rows, inRegion = (x, z) => { const i = Math.floor((x - region.x0) / region.cell), j = Math.floor((z - region.z0) / region.cell); if (j < 0 || j >= region.nz) return false; const r = rows[j]; for (let k = 0; k < r.length; k += 2) if (i >= r[k] && i < r[k] + r[k + 1]) return true; return false; };
  const fails = []; let points = 0, steps = 0, metres = 0, tapWalks = 0, stickWalks = 0, noPath = 0, arrived = 0;
  const blocked = {}, lost = [];
  const verify = (pathA, label) => {
    for (let i = 0; i < pathA.length; i += 2) {
      const x = pathA[i], z = pathA[i + 1]; points++;
      for (const c of nearby(x - R, z - R, x + R, z + R)) { const d = sdist(c, x, z); if (d < R - TOL - 1e-4) { fails.push(`${label}: inside ${c.tag} (overlap ${(R - d).toFixed(4)} m) at ${x.toFixed(2)}, ${z.toFixed(2)}`); return; } }
      if (!inRegion(x, z)) { fails.push(`${label}: off the walkable area at ${x.toFixed(2)}, ${z.toFixed(2)}`); return; }
      if (i >= 2) {
        const ax = pathA[i - 2], az = pathA[i - 1]; steps++; metres += Math.hypot(x - ax, z - az);
        for (const c of nearby(Math.min(ax, x), Math.min(az, z), Math.max(ax, x), Math.max(az, z))) {
          if (c.k === 'seg' && crossL(ax, az, x, z, c.ax, c.az, c.bx, c.bz)) { fails.push(`${label}: crossed ${c.tag} between ${ax.toFixed(2)},${az.toFixed(2)} and ${x.toFixed(2)},${z.toFixed(2)}`); return; }
          if (c.k === 'poly') { const P = c.pts, n = P.length / 2; for (let a = 0, b = n - 1; a < n; b = a++) if (crossL(ax, az, x, z, P[b * 2], P[b * 2 + 1], P[a * 2], P[a * 2 + 1])) { fails.push(`${label}: crossed the edge of ${c.tag} at ${x.toFixed(2)},${z.toFixed(2)}`); return; } }
        }
      }
    }
  };
  // the checker must be able to fail: made-up paths through the front wall, through the party wall, through the patio
  // fence and into a pool table are each caught
  {
    const f = await H(page, 'window.__onfoot.frame()'), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]];
    const line = (a, b) => { const out = []; for (let k = 0; k <= 10; k++) { const u = a[0] + ((b[0] - a[0]) * k) / 10, v = a[1] + ((b[1] - a[1]) * k) / 10; out.push(...g(u, v)); } return out; };
    const before = fails.length;
    verify(line([1.8, 7.0], [4.3, 7.0]), 'self-test front wall');
    verify(line([29.0, 2.0], [30.6, 2.0]), 'self-test party wall');
    verify(line([11.7, -4.0], [13.2, -4.0]), 'self-test patio fence');   // (2026-12-09, the mirror: the east fence at u 12.47, from the walk; u 2.0 before)
    verify(line([11.0, 6.9], [11.0, 6.9]), 'self-test pool table');
    const caught = fails.splice(before);
    await check('walks: the independent checker catches a path through the front wall, the party wall, the patio fence and into a pool table', async () => {
      expect(caught.length === 4, `caught ${caught.length} of 4: ${caught.join(' | ')}`);
      return caught.map((c) => c.split(': ')[1]).join('; ');
    });
    points = 0; steps = 0; metres = 0;
  }
  const BATCH = 20;
  for (let w0 = 0; w0 < WALKS; w0 += BATCH) {
    const batch = [];
    for (let w = w0; w < Math.min(WALKS, w0 + BATCH); w++) {
      const s = starts[w % starts.length], t = starts[(w * 7 + 3) % starts.length], seed = w * 2654435761 % 1000;
      batch.push(w % 2 ? { kind: 'tap', s, t } : { kind: 'stick', s, legs: [0, 1, 2, 3].map((k) => ({ yaw: ((seed * 37 + k * 97) % 360), sx: (((seed + k * 13) % 21) - 10) / 10, sy: (((seed * 3 + k * 7) % 21) - 10) / 10, run: (seed + k) % 3 === 0 })) });
    }
    const res = await H(page, `(() => { const o = window.__onfoot, out = [];
      for (const b of ${JSON.stringify(batch)}) {
        const st = o.go(b.s.x, b.s.z); let path = [st.x, st.z], info = '';
        if (b.kind === 'tap') {
          const dx = b.t.x - b.s.x, dz = b.t.z - b.s.z, d = Math.hypot(dx, dz), k = d > 60 ? 60 / d : 1;
          const p = o.tap(b.s.x + dx * k, b.s.z + dz * k);
          if (!p) { out.push({ kind: 'tap', path, nopath: true }); continue; }
          const r = o.sim(p.length / 1.2 + 10, true); path = path.concat(r.path); info = p.length;
          const e = o.pos(), last = p.waypoints[p.waypoints.length - 1];
          out.push({ kind: 'tap', path, info, end: e, miss: +Math.hypot(e.x - last.x, e.z - last.z).toFixed(3), gaveUp: e.gaveUp, moving: e.moving });
          continue;
        } else for (const L of b.legs) { o.look(L.yaw, 0); const r = o.walk(L.sx, L.sy, 1.5, L.run); path = path.concat(r.path); }
        out.push({ kind: b.kind, path, info, end: o.pos() });
      }
      return out; })()`);
    for (const [i, r] of res.entries()) {
      if (r.kind === 'tap') tapWalks++; else stickWalks++;
      if (r.nopath) { noPath++; continue; }
      verify(r.path, `walk ${w0 + i} (${r.kind})`);
      if (r.kind === 'tap') {
        if (r.miss <= 0.5 && !r.moving) arrived++;
        else if (r.gaveUp && r.gaveUp.by && r.gaveUp.by !== 'unknown') blocked[r.gaveUp.by] = (blocked[r.gaveUp.by] ?? 0) + 1;
        else lost.push(`walk ${w0 + i}: ${r.info} m path, ended ${r.miss} m short${r.moving ? ', still walking' : ''}`);
      }
    }
    if (fails.length > 20) break;
  }
  summary.walks = { tapWalks, stickWalks, noPath, arrived, blocked, lost: lost.length, points, steps, metres: Math.round(metres), colliders: cols.length, fails: fails.length };
  await check(`walks: ${WALKS} random walks never end inside a collider or cross a wall, the patio fence or the party wall`, async () => {
    expect(!fails.length, `${fails.length} failures: ${fails.slice(0, 6).join(' | ')}`);
    return `${tapWalks} tap-to-go + ${stickWalks} stick walks, ${points} positions over ${Math.round(metres)} m against ${cols.length} colliders and the region (${noPath} taps had no path; ${arrived}arrived; ${lost.length} lost)`;
  });
  await ctx.close().catch(() => {});
  // (owner, 2026-12-09, owner-refs/images/vv-loading-2026-12-09/phone-inside-passport-npc-through-wall.png: an NPC walked
  // through the wall with the window onto the patio) the crowd's own walks over a simulated night: from 18:00 to the
  // close, every live guest's move each sim step (one sim second in a fast-forward, a frame in play) is tested against
  // the walls', the windows' and the patio fence's centrelines (crowd.ts auditWalls). Before the repair a guest standing
  // up from a booth on the south wall started at the grid's nearest free cell, across the glass on the patio
  {
    const W = await open([640, 360], 'quality=low&day=Sat&hour=18&hint=0');
    await check('walks: the audit catches a made-up step through the south window, the front wall and the patio fence, and none along the floor', async () => {
      const t = await H(W.page, `[window.__onfoot.wallTest(23.1, 1.15, 23.7, 0.06), window.__onfoot.wallTest(1.8, 7.0, 4.3, 7.0), window.__onfoot.wallTest(11.7, -4.0, 13.2, -4.0), window.__onfoot.wallTest(20, 4, 24, 6)]`);
      expect(t[0] && t[1] && t[2] && !t[3], JSON.stringify(t));
      return `window ${t[0]}, front wall ${t[1]}, patio fence ${t[2]}, the floor ${t[3]}`;
    });
    await check('walks: over a simulated night (Sat 18:00 to past the close) no guest\'s move crosses a wall, a window or the patio fence', async () => {
      await H(W.page, 'window.__onfoot.resetAudits()');
      let r = null, peak = 0;
      for (let k = 0; k < 18; k++) { await H(W.page, 'window.__onfoot.fastForward(30)'); r = await H(W.page, 'window.__onfoot.wallReport()'); peak = Math.max(peak, (await H(W.page, 'window.__onfoot.peopleBrief()')).liveGuests ?? 0); }
      summary.wallAudit = { crossings: r.crossings, steps: r.steps, walls: r.walls };
      expect(r.walls >= 10 && r.steps >= 30000, `the audit saw ${r.walls} walls over ${r.steps} steps`);
      expect(r.crossings === 0, `${r.crossings} crossings: ${JSON.stringify(r.log.slice(0, 4))}`);
      return `${r.steps} sim steps (9 h), up to ${peak} live guests, ${r.walls} wall, window and fence lines: ${r.crossings} crossings`;
    });
    await check('walks: no console errors over the night', async () => { expect(!W.errors.length, W.errors.join(' | ')); });
    await W.ctx.close().catch(() => {});
  }
}

// ------------------------------------------------------------------------------------------------ seats and closed hours
if (want('seats')) {
  console.log('seats: tap to go to every seat');
  const { ctx, page, errors } = await open([640, 360], 'quality=low&day=Sat&hour=12&hint=0');
  await check('seats: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); });
  await H(page, 'window.__onfoot.freeze(true)');
  await check('seats: tap to go reaches every one of the 89 seats from just inside the main door and sits you down', async () => {
    const r = await H(page, `(() => { const o = window.__onfoot, st = o.startAt().door, out = [];
      for (const s of o.seats()) { o.go(st.x, st.z); const p = o.tapSeat(s.id); if (!p) { out.push({ id: s.id, kind: s.kind, nopath: true }); continue; } o.sim(p.length / 1.2 + 12, true); const e = o.pos(); out.push({ id: s.id, kind: s.kind, at: s.at, sat: e.sitting === s.id, len: p.length }); }
      return out; })()`);
    const bad = r.filter((x) => !x.sat);
    summary.seats = { n: r.length, kinds: [...new Set(r.map((x) => x.kind))], longest: Math.max(...r.map((x) => x.len ?? 0)) };
    expect(r.length === 89, `${r.length} seats`);   // 91 and, since 2026-11-16, the patio high-top's 2 stools; since 2026-12-08 six patio tables, not seven (4 chairs fewer)
    expect(!bad.length, `${bad.length} not seated: ${JSON.stringify(bad.slice(0, 6))}`);
    return `${summary.seats.n ?? 89} seats (${summary.seats.kinds.join(', ')}), all seated; paths up to ${summary.seats.longest} m`;
  });
  await check('seats: sit and stand work on each kind (the action button)', async () => {
    const r = await H(page, `(() => { const o = window.__onfoot, out = {};
      // (a seat a guest has taken offers no Sit: up to 40 seats of a kind are tried)
      const tries = {};
      for (const s of o.seats()) { if (out[s.kind]?.sit === 'sit' || (tries[s.kind] = (tries[s.kind] ?? 0) + 1) > 40) continue; o.go(s.approach.x, s.approach.z); const a = o.act(); const sat = o.pos().sitting; const b = a.did === 'sit' ? o.act() : { did: null }; out[s.kind] = { sit: a.did, sat, stand: b.did, after: o.pos().sitting }; }
      return out; })()`);
    const bad = Object.entries(r).filter(([, v]) => v.sit !== 'sit' || v.sat === null || v.stand !== 'stand' || v.after !== null);
    expect(!bad.length, JSON.stringify(r));
    return Object.keys(r).join(', ') + ': sit, then stand';
  });
  await ctx.close().catch(() => {});
}
if (want('closed')) {
  console.log('closed hours');
  const { ctx, page, errors } = await open([640, 360], 'quality=low&day=Tue&hour=9.5&hint=0');
  await check('closed: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); });
  await check('closed: at Tuesday 09:30 the doors are locked, there is no way in, and the lot is walkable; the hours and the chip say so', async () => {
    const r = await H(page, `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]];
      const out = { doors: o.doors(), clock: o.clock(), hud: o.hud() };
      const a = g(-1.2, 8.3); o.go(a[0], a[1]); const inside = g(10, 10); const p = o.tap(inside[0], inside[1]); o.sim(30, true); out.inPos = o.pos();
      const b = g(-1.2, 8.3); o.go(b[0], b[1]); const lotPt = o.yourCar().door; const q = o.tap(lotPt.x, lotPt.z); o.sim(60, true); out.lotPos = o.pos(); out.lotTap = !!q; out.inTap = p;
      return out; })()`);
    expect(r.doors.every((d) => d.locked), `doors: ${JSON.stringify(r.doors)}`);
    expect(!r.inPos.indoors, `got inside: ${JSON.stringify(r.inPos)}`);
    expect(r.lotTap && Math.hypot(r.lotPos.x - (await H(page, 'window.__onfoot.yourCar().door')).x, r.lotPos.z - (await H(page, 'window.__onfoot.yourCar().door')).z) < 0.8, `the lot walk: ${JSON.stringify(r.lotPos)}`);
    expect(/Closed/.test(r.hud.place.text) && /Simulated people · Closed/.test(r.hud.crowd.text), JSON.stringify(r.hud));   // (2026-12-08: no crowd level any more, the steady crowd)
    await shot(page, png('s1-closed-640x360-tue0930'));
    return `all ${r.doors.length} doors locked (${r.doors.map((d) => d.id).join(', ')}); a tap inside from the front walk ${r.inTap ? `found a path that ended outside (${r.inPos.u}, ${r.inPos.v})` : 'had no path'}; the walk to your car arrived; "${r.hud.place.text.trim()}", "${r.hud.crowd.text.trim()}"`;
  });
  // (2026-12-08, the doors' follow-up) the patio gate is shut while the bar is: its leaves across the gap and its collider
  // on, so the patio can't be reached from the frontage side
  await check('closed: the patio gate is shut with the doors (locked, leaves closed), and a tap onto the patio from outside the gate gets nobody in', async () => {
    const r = await H(page, `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]];
      const gate = o.doors().find((d) => d.id === 'gate');
      // (2026-12-09, the mirror: the gate at u 12.75 to 14.55, its outside on the apron; at u 3.4 to 5.2 before)
      const a = g(13.65, -6.9); o.go(a[0], a[1]); const pt = g(16.0, -2.6); const p = o.tap(pt[0], pt[1]); o.sim(40, true);
      return { gate, tap: !!p, pos: o.pos() }; })()`);
    expect(r.gate && r.gate.locked && r.gate.open === 0, 'the gate: ' + JSON.stringify(r.gate));
    expect(!(r.pos.v > -5.45 && r.pos.u > 12.52 && r.pos.u < 29.9), 'got onto the patio: ' + JSON.stringify(r.pos));
    return `gate locked, leaves shut (open ${r.gate.open}); a tap onto the patio from outside the gate ${r.tap ? 'found a path that ended' : 'had no path; stayed'} at u ${r.pos.u}, v ${r.pos.v}`;
  });
  // (owner, 2026-12-08 ~1:30 PM PT) the security guard is on the door during open hours only
  await check('closed: no security guard at the back door while the bar is closed (Tuesday 09:30)', async () => {
    const g = await H(page, 'window.__onfoot.guard()');
    expect(g && !g.onDuty && !g.visible && !g.offer, JSON.stringify(g));
    return `onDuty ${g.onDuty}, drawn ${g.visible}, no Show ID offer`;
  });
  await ctx.close().catch(() => {});
}

// ------------------------------------------------------------------------------------------------ honesty
if (want('honesty')) {
  console.log('honesty');
  const init = () => {
    window.__drawn = [];
    for (const P of [CanvasRenderingContext2D.prototype]) for (const k of ['fillText', 'strokeText']) { const f = P[k]; P[k] = function (t, ...a) { window.__drawn.push(String(t)); return f.call(this, t, ...a); }; }
  };
  const { ctx, page, errors } = await open([1280, 720], 'quality=high&day=Sat&hour=21&hint=1', false, init);
  await check('honesty: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); });
  const lookup = /LOOKUP = \{'sportsbar': "([^"]+)"\}/.exec(readFileSync(path.join(ROOT, 'tools/anaheim/venue.py'), 'utf8'))[1];
  const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
  await check('honesty: the real name appears nowhere in src/, the bar\'s shipped data or the built page (the tooling\'s lookup key, case and punctuation folded)', async () => {
    const key = fold(lookup), files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src', 'src/data/anaheim'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(path.join(ROOT, f)));
    const hits = [...files.map((f) => path.join(ROOT, f)), PAGE].filter((f) => fold(readFileSync(f, 'latin1')).includes(key));
    expect(!hits.length, `found in ${hits.join(', ')}`);
    return `${files.length + 1} files clean (every file under src/ and the built page)`;
  });
  await check('honesty: no "live" on any canvas; "live" in the UI only inside the two allowed negations; no real-time, odds, bet or currency words', async () => {
    await H(page, `(() => { document.getElementById('crowd').click(); })()`);
    const ui1 = await H(page, `(() => { const out = []; const walk = (n) => { if (n.nodeType === 3) { const t = n.textContent.trim(); if (t) out.push(t); } else if (n.nodeType === 1) { for (const a of ['aria-label', 'title', 'alt', 'placeholder']) if (n.getAttribute(a)) out.push(n.getAttribute(a)); for (const c of n.childNodes) walk(c); } }; walk(document.body); return out; })()`);
    await H(page, `(() => { document.querySelector('#about [data-close]').click(); document.getElementById('menu').click(); })()`);
    const canvas = await H(page, 'window.__drawn');
    const allUi = ui1.join(' • ');
    const allowed = allUi.replace(/Nothing here is live/g, '').replace(/not live/g, '');
    expect(!/\blive\b/i.test(allowed), `"live" in the UI: ${(allowed.match(/.{0,40}\blive\b.{0,40}/i) ?? [''])[0]}`);
    expect(!canvas.some((t) => /\blive\b/i.test(t)), `"live" on a canvas: ${canvas.filter((t) => /\blive\b/i.test(t)).join(' | ')}`);
    const words = /real-time|people here now|\bodds\b|moneyline|point spread|over\/under|parlay|wager|sportsbook|\bbet\b|[$€£¥]|\bUSD\b/i;
    const hit = [...canvas, ...ui1].filter((t) => words.test(t));
    expect(!hit.length, `forbidden words: ${hit.join(' | ')}`);
    expect(/Nothing here is live/.test(allUi), 'the tapped chip\'s sentence is missing');
    await H(page, `document.querySelector('#pause [data-close]').click()`);
    return `${canvas.length} canvas strings (${[...new Set(canvas)].slice(0, 8).map((t) => `"${t}"`).join(', ')}, ...) and ${ui1.length} UI strings with every sheet opened: clean`;
  });
  await check('honesty: the places file is not in the built page; no part of Lot 57\'s slice is; the bar slice\'s own description is', async () => {
    const html = readFileSync(PAGE, 'utf8'), places = JSON.parse(readFileSync(path.join(ROOT, 'src/data/anaheim/sportsbar-slice-places.json'), 'utf8'));
    const lot = JSON.parse(readFileSync(path.join(ROOT, 'src/data/anaheim/slice.json'), 'utf8')), bar = JSON.parse(readFileSync(path.join(ROOT, 'src/data/anaheim/sportsbar-slice.json'), 'utf8'));
    expect(!html.includes(places.what) && !html.includes(places.attribution), 'the places file is in the page');
    expect(!html.includes('Anaheim stadium-district slice'), 'Lot 57\'s slice text is in the page');
    const nums = lot.seg[0].p.slice(0, 16).join(',');
    expect(!html.includes(nums), `Lot 57's first segment (${nums}) is in the page`);
    expect(html.includes(bar.what), 'the bar slice\'s own description is missing');
    return `page ${(html.length / 1024).toFixed(0)} KB: no places file, no "${lot.what.slice(0, 30)}...", no ${nums.slice(0, 30)}...; has "${bar.what.slice(0, 40)}..."`;
  });
  // (owner, 2026-12-08: the seamless HUD) the "Simulated people" row (before the steady crowd of 2026-12-08 ~8 PM PT,
  // "Simulated crowd · <level>") is the first row of Tonight's sheet (the Tonight pill opens it); the credit stays on the HUD
  await check('honesty: the chip (in Tonight\'s sheet) and the credit are on screen and readable at 1280x720 (Sat 21:00)', async () => {
    const n = await shot(page, png('s1-1280x720-spawn-night'));
    await H(page, `document.getElementById('tonight').click()`); await frames(page, 1);
    const h = await H(page, 'window.__onfoot.hud()'), vp = page.viewportSize();
    await H(page, 'window.__onfoot.closeSheets()');
    const inView = (r) => r && r.visible && r.x >= 0 && r.y >= 0 && r.x + r.w <= vp.width + 1 && r.y + r.h <= vp.height + 1;
    expect(inView(h.crowd) && /Simulated people/.test(h.crowd.text) && !/Quiet|Easy|Lively|Packed/.test(h.crowd.text), JSON.stringify(h.crowd));
    expect(inView(h.credit) && /OpenStreetMap/.test(h.credit.text) && /Overture/.test(h.credit.text) && /TomTom/.test(h.credit.text) && /WorldCover/.test(h.credit.text), JSON.stringify(h.credit));
    return `${n}: "${h.crowd.text.trim()}", credit ${Math.round(h.credit.w)} x ${Math.round(h.credit.h)} px`;
  });
  await ctx.close().catch(() => {});
}

// ------------------------------------------------------------------------------------------------ crossing the doors
// (S4's second repair) --cross-hours=21 --cross-doors=patio --cross-walks=0: one pair of the cross group's door
// screenshots without the walks, to re-run a pair a long run lost to its time limit
const CA = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const CROSS_HOURS = CA('cross-hours', '12,21').split(',').map(Number), CROSS_DOORS = CA('cross-doors', 'main,patio,back').split(',');
const CROSS_WALK_DOORS = CA('cross-walks', '1') === '0' ? [] : ['main', 'patio', 'back'];
if (want('cross')) {
  for (const q of PRESETS) {
    console.log(`doors at ${q}`);
    const { ctx, page, errors } = await open([1280, 720], `quality=${q}&ultra=1&day=Sat&hour=12&hint=0`);
    await check(`cross ${q}: boots with no console errors`, async () => { expect(!errors.length, errors.join(' | ')); });
    if (q === 'ultra') await H(page, 'window.__onfoot.setQuality("ultra")');
    for (const door of CROSS_WALK_DOORS) for (const v of ['first', 'third']) {
      await check(`cross ${q}: walking out of the ${door} door in ${v} person switches the state on the crossing frame; nothing in the street world and no caster changes but the listed swaps`, async () => {
        const r = await H(page, `window.__onfoot.cross('${door}', '${v}')`);
        expect(r.mismatched === 0, `${r.mismatched} steps where the state didn't match the camera's side`);
        expect(r.crossings.length >= 1 && r.flips.length === r.crossings.length && r.flips.every((f, i) => f === r.crossings[i]), `flips ${r.flips} vs crossings ${r.crossings}`);
        const a = r.before, b = r.after;
        expect(a && b && a.state === 'inside' && b.state === 'outside', `${a?.state} -> ${b?.state}`);
        const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
        expect(same(a.streets, b.streets), 'the street batches differ');
        expect(same(a.trees, b.trees), 'the trees differ');
        // the listed swaps: the parked cars (stand-ins to detailed models) and your car (its stand-in to the full car)
        const swaps = new Set(['your-car', 'your-car-standin']);
        if (a.casters) for (const k of ['sun']) {
          const da = a.casters[k].filter((n) => !n.startsWith('parked-') && !swaps.has(n)).sort(), db = b.casters[k].filter((n) => !n.startsWith('parked-') && !swaps.has(n)).sort();
          expect(same(da, db), `casters differ: ${da.filter((n) => !db.includes(n)).slice(0, 5)} / ${db.filter((n) => !da.includes(n)).slice(0, 5)}`);
          expect(da.includes('avatar'), `your avatar isn't a caster: ${da.slice(0, 8)}`);
        }
        if (a.avatar?.lod === 0 || b.avatar?.lod === 0) expect(!a.avatar.lod0CastShadow && !b.avatar.lod0CastShadow && (a.avatar.lod !== 0 || a.avatar.caster.hidden), JSON.stringify([a.avatar, b.avatar]));
        summary[`cross-${q}-${door}-${v}`] = { before: { parked: a.parked, yourCar: a.yourCar }, after: { parked: b.parked, yourCar: b.yourCar } };
        return `${r.steps} steps, flipped at step ${r.flips.join(', ')} (crossing ${r.crossings.join(', ')}); swaps: parked near ${a.parked.near} -> ${b.parked.near}, your car ${a.yourCar} -> ${b.yourCar}; ${a.streets.near.length} near and ${a.streets.far.length} far street meshes and ${a.trees.length} tree meshes the same; ${a.casters ? a.casters.sun.length + ' sun casters inside, ' + b.casters.sun.length + ' outside' : 'no map'}`;
      });
    }
    // the screenshots on both sides of each door: inside looking out, then 0.5 m past the door at the same yaw and pitch
    for (const hour of CROSS_HOURS) for (const door of CROSS_DOORS) {
      await check(`cross ${q}: screenshots on both sides of the ${door} door at ${hour}:00`, async () => {
        const names = [];
        for (const sideIn of [true, false]) {
          await H(page, `(() => { const o = window.__onfoot; o.view('first'); o.setClock('Sat', ${hour}); const f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]];
            const door = '${door}', out = door === 'back' ? [0, 1] : [0, -1], c = door === 'main' ? [10.9, 0.38] : door === 'back' ? [7.6, 16.4] : [17.1, 0.35];   // (2026-12-08: the three doors; the main door at u 10.3 to 12.1 since the entrance moved west; u 20.75 to 22.55 on the storefront since that evening; u 10.0 to 11.8 since the mirror, 2026-12-09)
            const k = ${sideIn ? -1.4 : 0.6}, p = g(c[0] + out[0] * k, c[1] + out[1] * k); o.go(p[0], p[1]);
            const yaw = Math.atan2(out[0] * f.A[0] + out[1] * f.B[0], out[0] * f.A[1] + out[1] * f.B[1]) * 180 / Math.PI; o.look(yaw, -4); })()`);
          const n = png(`s1-door-${door}-${sideIn ? 'in' : 'out'}-${q}-${hour}00`); await capturePose(page, n); names.push(n);
          const v = await H(page, 'window.__onfoot.vis()'); summary[`door-${door}-${q}-${hour}-${sideIn ? 'in' : 'out'}`] = { state: v.state, parked: v.parked, yourCar: v.yourCar };
        }
        return names.join(', ');
      });
    }
    await ctx.close().catch(() => {});
  }
}

// A diagnostics row must compare one simulation tick across the normal,
// shadow and colour passes. Render two complete game frames at the new pose,
// then stop between rows so guests cannot move while Playwright reads it.
const settlePose = async (page) => page.evaluate(async (timeout) => {
  const o = window.__onfoot, target = o.frames + 2, start = performance.now();
  o.buildLotFolk();
  o.freeze(false);
  while (o.frames < target) {
    if (performance.now() - start > timeout) throw new Error('Two game frames failed to render');
    await new Promise(requestAnimationFrame);
  }
  o.freeze(true);
}, T);

// ------------------------------------------------------------------------------------------------ budgets at the poses
if (want('budgets')) {
  const sizes = [[844, 390, ['door', 'tv-east', 'stall', 'patio', 'overhead']], [390, 844, ['door', 'overhead']]];
  summary.budgets = summary.budgets ?? {};
  for (const [w, h, poses] of sizes) {
    console.log(`budgets at ${w}x${h}`);
    const { ctx, page, errors } = await open([w, h], 'quality=low&ultra=1&day=Sat&hour=21&hint=0');
    await check(`budgets ${w}x${h}: boots with no console errors`, async () => { expect(!errors.length, errors.join(' | ')); });
    for (const q of PRESETS) {
      await H(page, `window.__onfoot.setQuality('${q}')`);
      for (const pose of poses) {
        await check(`budgets ${w}x${h} ${q} ${pose}: the pass without people within the "without people or items" row; breakdown() within 1% of the pass; the maps once a frame`, async () => {
          const r = await H(page, `window.__onfoot.pose('${pose}')`);
          await settlePose(page);
          // Take both map measurements in the same simulation tick. Otherwise a
          // guest can step out of the pool light between the two renders.
          const { s, b, v, bud, mapsOff } = await page.evaluate(() => {
            const o = window.__onfoot, s = o.stats(), b = o.breakdown(), v = o.vis(), bud = o.budget();
            let mapsOff = null;
            if (v.quality !== 'low') {
              o.avatarCaster(false);
              try { mapsOff = o.mapBy(); } finally { o.avatarCaster(true); }
            }
            return { s, b, v, bud, mapsOff };
          });
          const av = b.groups.avatar ?? { calls: 0, tris: 0 };
          // S1's static scenery row predates the guest meshes and crowd cards.
          // Keep the populated pass and frame under S3's limits as well.
          const pi = ['avatar', 'staff', 'items', 'people', 'cards'].reduce((acc, k) => ({ calls: acc.calls + (b.groups[k]?.calls ?? 0), tris: acc.tris + (b.groups[k]?.tris ?? 0) }), { calls: 0, tris: 0 });
          const lessCalls = s.pass.calls - pi.calls, lessTris = s.pass.tris - pi.tris;
          const [bc, bt] = bud.noPeople;
          const okPass = lessCalls <= bc && lessTris <= bt;
          const agree = Math.abs(b.total.calls - s.pass.calls) <= Math.max(1, s.pass.calls * 0.01) && Math.abs(b.total.tris - s.pass.tris) <= s.pass.tris * 0.01;
          // the frame: the pass, at Ultra GTAO's normal pass as measured (the pass less the lines, points, overlays and
          // meshes without normals it leaves out), each map once, the post quads
          const aoC = s.ao ? s.ao.calls : 0, aoT = s.ao ? s.ao.tris : 0, mapsCalls = Object.values(s.maps).filter((m) => !m.frozen).reduce((a, m) => a + m.calls, 0), mapsTris = Object.values(s.maps).filter((m) => !m.frozen).reduce((a, m) => a + m.tris, 0);
          const post = s.frame.calls - s.pass.calls - aoC - mapsCalls, postTris = s.frame.tris - s.pass.tris - aoT - mapsTris;
          const once = q === 'low' ? Math.abs(s.frame.tris - s.pass.tris) <= s.pass.tris * 0.01 : post >= 0 && post <= 30 && Math.abs(postTris) <= s.frame.tris * 0.01;
          // your avatar's caster: the sun's map drops by its own triangles with its castShadow off
          const casterDrop = q === 'low' ? null : s.maps.sun.tris - mapsOff.sun.total;
          const row = { pose, state: v.state, view: v.view, pass: s.pass, frame: s.frame, ao: s.ao, maps: s.maps, groups: b.groups, avatar: av, lessPeople: { calls: lessCalls, tris: lessTris }, budget: bud.noPeople, breakdown: b.total, post, postTris, casterDrop, parked: v.parked, yourCar: v.yourCar, frameMs: s.frameMs };
          summary.budgets[`${w}x${h}-${q}-${pose}`] = row;
          const gtxt = Object.entries(b.groups).map(([g2, x]) => `${g2} ${x.calls}/${fmt(x.tris)}`).join(', ');
          expect(r.state === v.state, 'state');
          expect(agree, `breakdown ${b.total.calls}/${b.total.tris} vs pass ${s.pass.calls}/${s.pass.tris}`);
          expect(once, `frame ${s.frame.calls}/${s.frame.tris} vs pass ${s.pass.calls}/${s.pass.tris} + AO ${aoC}/${aoT} + maps ${mapsCalls}/${mapsTris}: post ${post} calls, ${postTris} tris`);
          if (q !== 'low') expect(casterDrop > 0, `the sun's map didn't drop with your avatar's caster off (${casterDrop})`);
          // the sun's map within its row of the sums less the items and the people other than your avatar (5 at HD, 19
          // at Ultra, and Ultra's 16 pool-slot people's empty calls inside and overhead)
          const SUN = { high: { inside: [91, 181.0e3], outside: [126, 333.0e3], overhead: [126, 333.0e3] }, ultra: { inside: [136, 422.0e3], outside: [146, 604.7e3], overhead: [146, 604.7e3] } };
          if (q !== 'low') { const [mc, mt] = SUN[q][v.state]; expect(s.maps.sun.calls <= mc && s.maps.sun.tris <= mt, `the sun's map ${s.maps.sun.calls}/${fmt(s.maps.sun.tris)} > ${mc}/${fmt(mt)}`); }
          // S3 added up to eight players and watchers per table. Attribute
          // every triangle, retaining S1's isolated table and lamp check.
          if (q === 'ultra' && v.state !== 'outside') for (const k of [1, 2]) {
            const id = `pool-${k}`, m = s.maps[id], own = v.poolTris[k - 1];
            const { total, by } = mapsOff[id], groups = Object.fromEntries(by);
            const guests = groups['lod#'] ?? 0, members = v.people[`pool${k}`];
            expect(members.length <= 8 && !v.people.castingNotLod1.length && (!guests || members.length), `${id} guests ${members}, bad casters ${v.people.castingNotLod1}`);
            expect(groups['pool-#-table'] + groups['pool-#-light'] === own && own === 684, `${id} table + lamp ${JSON.stringify(groups)}`);
            expect(m && total === m.tris && Math.abs(m.tris - guests - own) <= 2, `${id} draws ${m?.tris} triangles, expected ${guests} guest + ${own} table and lamp`);
            expect(m.calls <= (v.state === 'inside' ? 177 : 187) && m.tris <= 98800, `${id} ${m.calls} calls / ${m.tris} triangles`);
          }
          const limit = bud.budget;
          expect(s.pass.calls <= limit.calls && s.pass.tris <= limit.tris, `populated pass ${s.pass.calls}/${s.pass.tris} > ${limit.calls}/${limit.tris}`);
          expect(s.frame.calls <= limit.frameCalls && s.frame.tris <= limit.frameTris, `populated frame ${s.frame.calls}/${s.frame.tris} > ${limit.frameCalls}/${limit.frameTris}`);
          expect(okPass, `pass less the people and items ${lessCalls} calls, ${fmt(lessTris)} > ${bc}, ${fmt(bt)} (${gtxt})`);
          // the rows as drawn at the pose: the venue, all the streets and the trees, each within its allocation
          const A = bud.alloc, gv = b.groups.venue ?? { calls: 0, tris: 0 }, gt = b.groups.trees ?? { calls: 0, tris: 0 };
          const gs = ['near streets', 'far streets'].reduce((a, k) => ({ calls: a.calls + (b.groups[k]?.calls ?? 0), tris: a.tris + (b.groups[k]?.tris ?? 0) }), { calls: 0, tris: 0 });
          expect(gv.calls <= A.venue[0] && gv.tris <= A.venue[1], `the venue ${gv.calls}/${fmt(gv.tris)} > ${A.venue[0]}/${fmt(A.venue[1])}`);
          expect(gs.calls <= A.streets[0] && gs.tris <= A.streets[1], `the streets ${gs.calls}/${fmt(gs.tris)} > ${A.streets[0]}/${fmt(A.streets[1])}`);
          expect(gt.calls <= A.trees[0] && gt.tris <= A.trees[1], `the trees ${gt.calls}/${fmt(gt.tris)} > ${A.trees[0]}/${fmt(A.trees[1])}`);
          return `${v.state}: pass ${s.pass.calls}/${fmt(s.pass.tris)}, less people and items (${pi.calls}/${fmt(pi.tris)}) ${lessCalls}/${fmt(lessTris)} of ${bc}/${fmt(bt)}; frame ${s.frame.calls}/${fmt(s.frame.tris)}; maps ${Object.entries(s.maps).map(([n2, m]) => `${n2} ${m.calls}/${fmt(m.tris)}${m.frozen ? ' frozen' : ''}`).join(', ') || 'none'}; ${s.ao ? `AO pass ${s.ao.calls}/${fmt(s.ao.tris)}; ` : ''}post ${post}; caster ${casterDrop ?? '-'}; [${gtxt}]`;
        });
      }
    }
    await ctx.close().catch(() => {});
  }
}

// ------------------------------------------------------------------------------------------------ the page's own rates here (O7)
if (want('rates')) {
  const { ctx, page, errors, bootS } = await open([844, 390], 'quality=low&ultra=1&day=Sat&hour=21&hint=0');
  await check('rates: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); return `boot ${bootS} s; buildMs ${await H(page, 'window.__onfoot.buildMs')}`; });
  summary.rates = {};
  for (const q of PRESETS) {
    await check(`rates ${q}: the warm-up after the switch (3 frames) and the rate over the next 4 frames at the door pose, 844x390`, async () => {
      const t0 = Date.now(); await H(page, `window.__onfoot.setQuality('${q}')`); await H(page, `window.__onfoot.pose('door')`); const tSwitch = (Date.now() - t0) / 1000;
      const t1 = Date.now(); await frames(page, 3); const warm = (Date.now() - t1) / 1000;
      const t2 = Date.now(); await frames(page, 4); const per = (Date.now() - t2) / 4000;
      const st = await H(page, '(() => { const o = window.__onfoot; return { frameMs: o.stats().frameMs }; })()');
      summary.rates[q] = { switchS: +tSwitch.toFixed(1), warmS: +warm.toFixed(1), secondsPerFrame: +per.toFixed(2), fps: +(1 / per).toFixed(2), cpuFrameMs: st.frameMs };
      return `switch ${tSwitch.toFixed(1)} s, 3 warm-up frames ${warm.toFixed(1)} s, then ${per.toFixed(2)} s a frame (${(1 / per).toFixed(2)} fps); the page's CPU ${st.frameMs} ms a frame`;
    });
  }
  await ctx.close().catch(() => {});
}

// ------------------------------------------------------------------------------------------------ your avatar's shadow
if (want('shadows')) {
  for (const q of PRESETS.filter((p) => p !== 'low')) {
    console.log(`shadows at ${q}`);
    const { ctx, page, errors } = await open([1280, 720], `quality=${q}&ultra=1&day=Sat&hour=12&hint=0`);
    await check(`shadows ${q}: boots with no console errors`, async () => { expect(!errors.length, errors.join(' | ')); });
    if (q === 'ultra') {
      // the page opened at Ultra by your car, outside, where the pool spots' maps are frozen: each is drawn once anyway,
      // so the glazing never shows a spot map that was never rendered (S1 left it empty until you went in)
      await check('shadows ultra: opened outside, both pool spots\' maps are frozen and were drawn once', async () => {
        await frames(page, 2);
        const v = await H(page, 'window.__onfoot.vis()');
        expect(v.state === 'outside', `state ${v.state}`);
        expect(v.poolSpots.every((p) => p && p.castShadow && !p.updating && p.drawn), JSON.stringify(v.poolSpots));
        return `state ${v.state}; pool spots ${JSON.stringify(v.poolSpots)}`;
      });
      await H(page, 'window.__onfoot.setQuality("ultra")');
    }
    // The original lot position now backs onto a parked car. Check both
    // the pinched orbit here and the full orbit in the open lot junction.
    for (const where of ['lot', 'walk', 'bumper']) for (const v of where === 'bumper' ? ['third'] : ['first', 'third']) {
      await check(`shadows ${q}: your avatar's shadow in ${v} person (${where}, noon, the sun behind the camera), and its caster in the sun's map`, async () => {
        await H(page, `(() => { const o = window.__onfoot; o.setClock('Sat', 12); o.view('${v}'); const f = o.frame(), g = (u, w) => [f.O[0] + u * f.A[0] + w * f.B[0], f.O[1] + u * f.A[1] + w * f.B[1]];
          const p = '${where}' === 'walk' ? g(-1.6, 4) : '${where}' === 'lot' && '${v}' === 'third'
            ? [-6613.2, -9374.9] : [o.yourCar().spawn.x + 2.5, o.yourCar().spawn.z - 3];
          o.go(p[0], p[1]);
          o.look(180, ${v === 'first' ? -38 : -14}); })()`);
        await settlePose(page);
        const n = png(`s1-shadow-${q}-${v}-${where}-noon`); await page.screenshot({ path: path.join(OUT, n), timeout: 900000 });
        const { v2, b, drop, distance } = await page.evaluate(() => {
          const o = window.__onfoot, before = o.stats().maps.sun.tris;
          o.avatarCaster(false);
          let after;
          try { after = o.stats().maps.sun.tris; } finally { o.avatarCaster(true); }
          return { v2: o.vis(), b: o.breakdown(), drop: before - after, distance: o.talkCam().camToYou };
        });
        expect(drop > 0, `no drop (${drop})`);
        if (v === 'first') expect(b.groups.avatar && b.groups.avatar.calls === 1 && b.groups.avatar.tris === 0, `avatar in the pass: ${JSON.stringify(b.groups.avatar)}`);
        if (v === 'third') {
          expect(v2.avatar.caster.hidden && !v2.avatar.lod0CastShadow, JSON.stringify(v2.avatar));
          if (where === 'bumper') expect(distance < 0.7 && v2.avatar.lod === 1 && b.groups.avatar.tris === 0, `obstructed orbit ${distance} m: ${JSON.stringify(v2.avatar)}`);
          else expect(distance >= 0.7 && v2.avatar.lod === 0 && b.groups.avatar.tris > 0, `clear orbit ${distance} m: ${JSON.stringify(v2.avatar)}`);
        }
        summary[`shadow-${q}-${v}-${where}`] = { drop, avatar: v2.avatar, pass: b.groups.avatar };
        return `${n}: the sun's map drops ${fmt(drop)} triangles with the caster off; the avatar in the pass ${JSON.stringify(b.groups.avatar)}; caster ${JSON.stringify(v2.avatar.caster)}`;
      });
    }
    await ctx.close().catch(() => {});
  }
}

// ------------------------------------------------------------------------------------------------ cars as measured
if (want('cars')) {
  const { ctx, page, errors } = await open([844, 390], 'quality=low&ultra=1&day=Sat&hour=21&hint=0');
  await check('cars: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); });
  const yours = {};
  for (const q of PRESETS) {
    await H(page, `window.__onfoot.setQuality('${q}')`); await H(page, `window.__onfoot.pose('stall')`); await settlePose(page);
    const b = await H(page, 'window.__onfoot.breakdown()'), v = await H(page, 'window.__onfoot.vis()'), p = await H(page, 'window.__onfoot.parkedList()'), c = await H(page, 'window.__onfoot.yourCarTris()');
    yours[q] = { car: c, drawn: b.groups['your-car'], parked: Object.fromEntries(Object.entries(b.groups).filter(([k]) => k.startsWith('parked'))), near: v.parked, list: p };
  }
  summary.cars = yours;
  // (2026-12-01: the numbers follow the cars as they are built now. The Rossini GT's phone model measured 35,102
  // triangles here and its high model 120,976; the check still held S1's 62.2k and 118.3k from before the cars were
  // rebuilt in the driving game's lanes, and failed on the build from before this session as well. Within 2% of the
  // new numbers: it exists to notice the next change in what your car costs the venue.)
  await check('cars: your car 35.1k at Low and 121.0k at HD and Ultra (2%), the parked cars detailed and far x their caps, no stand-ins, in 31 calls or fewer', async () => {
    const L = yours.low?.car?.tris, Hd = yours.high?.car?.tris, U = yours.ultra?.car?.tris;
    if (L) expect(Math.abs(L - 35.1e3) <= 35.1e3 * 0.02, `Low ${L}`);
    if (Hd) expect(Math.abs(Hd - 121.0e3) <= 121.0e3 * 0.02, `HD ${Hd}`);
    if (U) expect(Math.abs(U - 121.0e3) <= 121.0e3 * 0.02, `Ultra ${U}`);
    const notes = [];
    for (const [q, y] of Object.entries(yours)) {
      const calls = Object.values(y.parked).reduce((a, x) => a + x.calls, 0), tris = Object.values(y.parked).reduce((a, x) => a + x.tris, 0);
      // (2026-12-01: 3,100 a detailed car at Low and HD, from 2,880, and 5,800 at Ultra, from 5,600: the parked cars
      // as they are built now measure 18,192 triangles at Low against the old row's 17,448, on the build from before
      // that day as well, and 208,576 at Ultra against 202,664)
      // (2026-12-09, parked.ts: no stand-ins at any mode) a detailed car 3,700 at Low (the phone model with five-spoke
      // rims) and 6,650 at HD and Ultra (the high model with them); the rest 1,270 at Low (the far level) and 3,100 at
      // HD and Ultra (the phone model); a contact patch 2 a car; 5 kinds x 3 parts x 2 levels + 1 = 31 calls at most
      const cap = (q === 'low' ? 3700 : 6650) * y.near.detailed + (q === 'low' ? 1270 : 3100) * (y.near.far ?? 0) + 152 * y.near.standins + 2 * y.near.count;
      expect(calls <= 31 && tris <= cap + 1 && y.near.standins === 0, `${q}: ${calls} calls, ${tris} > ${cap}, ${y.near.standins} stand-ins`);
      notes.push(`${q}: your car ${fmt(y.car.tris)} in ${y.car.calls} meshes (${fmt(y.drawn?.tris ?? 0)} of it in view at the pose); parked ${y.near.detailed} detailed + ${y.near.far} far (${y.near.farLevel}) = ${fmt(tris)} in ${calls} calls (cap ${fmt(cap)})`);
    }
    return notes.join('; ');
  });
  // Since the owner's December 8 car upgrade both presets use the high
  // models. Ultra extends their reach from the nearest 12 to the nearest 36.
  await check('cars: HD to Ultra upgrades distant models in place, preserving every stall, colour and kind', async () => {
    const a = yours.high?.list, b = yours.ultra?.list;
    expect(a && b, 'need HD and Ultra');
    expect(a.quality === 'high' && b.quality === 'high' && a.count === b.count && JSON.stringify(a.kinds) === JSON.stringify(b.kinds), `${JSON.stringify(a).slice(0, 200)} vs ${JSON.stringify(b).slice(0, 200)}`);
    expect(a.placements.length === a.count && JSON.stringify(a.placements) === JSON.stringify(b.placements), 'a car moved, turned or changed colour');
    for (const [row, cap] of [[yours.high.near, 12], [yours.ultra.near, 36]]) {
      expect(row.near === cap && row.detailed === Math.min(cap, a.count) && row.far === a.count - row.detailed, `cap ${cap}: ${JSON.stringify(row)}`);
    }
    expect(yours.ultra.near.detailed > yours.high.near.detailed, 'no distant car upgraded');
    return `${a.count} cars kept the same model, colour and transform, ${yours.high.near.detailed} → ${yours.ultra.near.detailed} detailed`;
  });
  await ctx.close().catch(() => {});
}

// ------------------------------------------------------------------------------------------------ what a switch leaves behind
// Low -> HD -> Ultra -> HD -> Low, twice, with the overhead pose after each switch: renderer.info.memory's textures and
// geometries (each read after two frames and a stats() call, which renders the pass, the maps and the AO pass). A
// switch disposes what it replaces: the post chain's passes and targets, the far set, the trees' instanced meshes,
// your car's geometries and its own materials, your avatar (its skeleton's bone texture and its own textures too),
// the parked cars' models and stand-ins' material; and every clock change's environment map frees the old one's render
// target. The first round leaves the game builders' caches warm (the car materials' high-quality maps, HD's palm crowns
// and canopies, the sun's map kept at Low), so the first round sets the baseline and the second must come back to it
// exactly; the first round's residue is logged. S3a: the crowd's bodies are a moving population (who's in, who's at
// LOD 1, a filler made live is a new person), so the people's own geometries (peopleGeometries(): the uploaded geometries
// of the bodies the crowd holds now, the guests', the spares' and the staff's) are read with each row and taken off the
// count; a body let go without being disposed is in none of the crowd's lists, so it stays in the rest and is caught.
if (want('memory')) {
  const { ctx, page, errors } = await open([844, 390], 'quality=low&ultra=1&day=Sat&hour=21&hint=0');
  await check('memory: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); });
  const read = async (q) => {
    await page.evaluate((quality) => {
      const o = window.__onfoot; o.setQuality(quality); o.pose('overhead');
    }, q);
    await settlePose(page);
    return page.evaluate((q) => {
      const o = window.__onfoot, st = o.stats(), people = o.peopleGeometries();
      return { q, textures: st.textures, geometries: st.geometries - people, people, programs: st.programs, lot: o.lotFolk() };
    }, q);
  };
  const seq = ['high', 'ultra', 'high', 'low'], rows = [await read('low')];
  for (let c = 0; c < 2; c++) for (const q of seq) rows.push(await read(q));
  summary.memory = rows;
  await check('memory: Low -> HD -> Ultra -> HD -> Low comes back to the same textures and geometries, round after round (the first round warms the game builders\' caches)', async () => {
    const start = rows[0], one = rows[4], two = rows[8];
    for (const r of rows) expect(r.lot.ready && r.lot.folk.length === ({ low: 5, high: 10, ultra: 16 })[r.q], `${r.q} lot not fully built`);
    const txt = rows.map((r) => `${r.q} ${r.textures}t/${r.geometries}g` + (r.people ? ` (+${r.people}g people)` : '')).join(' -> ');
    for (let k = 2; k <= 4; k++) expect(rows[k + 4].textures === rows[k].textures && rows[k + 4].geometries === rows[k].geometries, `at ${rows[k].q} (step ${k}) the second round reads ${rows[k + 4].textures}t/${rows[k + 4].geometries}g, the first ${rows[k].textures}t/${rows[k].geometries}g: ${txt}`);
    expect(two.textures === one.textures && two.geometries === one.geometries, `the second round left ${two.textures - one.textures} textures and ${two.geometries - one.geometries} geometries more: ${txt}`);
    return `${txt}; the first round's residue over the start: ${one.textures - start.textures} textures, ${one.geometries - start.geometries} geometries (caches); the second round adds 0 and 0`;
  });
  await ctx.close().catch(() => {});
}

// ------------------------------------------------------------------------------------------------ the phase's screenshots
if (want('shots')) {
  const SHOTS = [
    ['door', 'first', 'the door (first person)', (o) => o.pose('door')],
    ['bar', 'first', 'at the bar', `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.view('first'); const p = g(22.5, 9.4); o.go(p[0], p[1]); const t = g(29.5, 12.5); o.look(Math.atan2(t[0] - p[0], t[1] - p[1]) * 180 / Math.PI, -6); })()`],
    ['tv', 'first', 'toward the big screen over the bar', `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.view('first'); const p = g(21.0, 8.9); o.go(p[0], p[1]); const t = g(29.8, 9.65); o.look(Math.atan2(t[0] - p[0], t[1] - p[1]) * 180 / Math.PI, 2); })()`],
    ['pool', 'first', 'at the pool tables', `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.view('first'); const p = g(13.15, 9.6); o.go(p[0], p[1]); const t = g(11.0, 5.0); o.look(Math.atan2(t[0] - p[0], t[1] - p[1]) * 180 / Math.PI, -22); })()`],
    ['spawn', 'first', 'the spawn by your car', `(() => { const o = window.__onfoot, y = o.yourCar(), f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.view('first'); o.go(y.spawn.x, y.spawn.z); const t = g(6.4, 16.5); const p = o.pos(); o.look(Math.atan2(t[0] - p.x, t[1] - p.z) * 180 / Math.PI, 0); })()`],
    ['patio', 'third', 'third person on the patio', (o) => o.pose('patio')],
    ['overhead', 'overhead', 'overhead with the walls cut away', (o) => o.pose('overhead')],
    ['exterior', 'first', 'the exterior from the lot', `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]], fd = (d, s) => [d * -0.932 + s * 0.362, d * 0.362 + s * 0.932]; o.view('first'); const p = g(...fd(7.6, 1.0)); o.go(p[0], p[1]); const q = o.pos(), t = g(...fd(0, 10.5)); o.look(Math.atan2(t[0] - q.x, t[1] - q.z) * 180 / Math.PI, 7); })()`],
    ['freeway', 'first', 'the I-5 from the patio rail', `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.camera(null); o.view('first'); const p = g(6.0, -3.95); o.go(p[0], p[1]); const q = o.pos(), t = g(40, -70); o.look(Math.atan2(t[0] - q.x, t[1] - q.z) * 180 / Math.PI, 4); })()`],
    ['katella', 'first', 'the I-5 bridge from East Katella (a fixed camera, off the walkable area)', `(() => { const o = window.__onfoot; o.camera([-6566, 1.7, -9221, -6690, 6.5, -9250]); })()`],
    // S1's repair: the darts (the boards' faces), the neon over the restrooms (read "+3" and the ball until 2026-12-01; now "V & V"), the chalk
    // centre circle (a look down from 2.75 m) and the ceiling (a look up)
    ['darts', 'first', 'the darts from behind the oche', `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.view('first'); const p = g(10.1, 11.4); o.go(p[0], p[1]); const q = o.pos(), t = g(10.1, 15.7); o.look(Math.atan2(t[0] - q.x, t[1] - q.z) * 180 / Math.PI, 2); })()`],
    ['neon', 'first', 'the V & V neon over the chalkboard in the staff nook (a fixed camera)', `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; const a = g(25.6, 1.95), b = g(29.8, 1.95); o.camera([a[0], 2.0, a[1], b[0], 2.7, b[1]]); })()`],
    ['circle', 'first', 'the chalk centre circle from above (a fixed camera at 2.75 m)', `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; const a = g(23.25, 4.85), b = g(23.25, 6.4); o.camera([a[0], 2.75, a[1], b[0], 0.15, b[1]]); })()`],
    ['ceiling', 'first', 'the ceiling (looking up the room)', `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.view('first'); const p = g(14.0, 8.0); o.go(p[0], p[1]); const q = o.pos(), t = g(26, 8); o.look(Math.atan2(t[0] - q.x, t[1] - q.z) * 180 / Math.PI, 18); })()`],
  ];
  const FIXED = new Set(['katella', 'neon', 'circle']);
  const plan = [
    [[1280, 720], 'high', ['door', 'bar', 'tv', 'pool', 'spawn', 'patio', 'overhead', 'exterior', 'freeway', 'katella', 'darts', 'neon', 'circle', 'ceiling'], [12, 21]],
    [[844, 390], 'low', ['door', 'spawn', 'patio', 'overhead', 'exterior', 'freeway'], [12, 21]],
    [[390, 844], 'low', ['door', 'spawn', 'overhead'], [12, 21]],
    [[1280, 720], 'ultra', ['door', 'patio', 'exterior'], [21]],
  ];
  for (const [size, q, which, hours] of plan) {
    if (!PRESETS.includes(q)) continue;
    console.log(`shots ${size.join('x')} ${q}`);
    const { ctx, page, errors } = await open(size, `quality=${q}&ultra=1&day=Sat&hour=12&hint=0`, size[0] < 900);
    await check(`shots ${size.join('x')} ${q}: boots with no console errors`, async () => { expect(!errors.length, errors.join(' | ')); });
    if (q === 'ultra') await H(page, 'window.__onfoot.setQuality("ultra")');
    for (const hour of hours) for (const id of which) {
      const s = SHOTS.find((x) => x[0] === id);
      await check(`shots ${size.join('x')} ${q} ${hour}:00: ${s[2]}`, async () => {
        if (!FIXED.has(id)) await H(page, 'window.__onfoot.camera(null)');
        if (typeof s[3] === 'function') await H(page, `(() => { const o = window.__onfoot; (${s[3].toString()})(o); })()`); else await H(page, s[3]);
        await H(page, `window.__onfoot.setClock('Sat', ${hour})`);
        const n = png(`s1-${size.join('x')}-${q}-${id}-${hour === 12 ? 'noon' : 'night'}`); await capturePose(page, n);
        const st = await H(page, '(() => { const o = window.__onfoot, v = o.vis(); return { state: v.state, view: v.view, yourCar: v.yourCar, near: v.parked.near }; })()');
        return `${n}: ${st.view}, ${st.state}; parked near ${st.near}, your car ${st.yourCar}`;
      });
    }
    await ctx.close().catch(() => {});
  }
}
await closeAll();

// ------------------------------------------------------------------------------------------------ Vega & Vinnie's (2026-11-16)
// ------------------------------------------------------------------------------------------------ the seamless HUD
// (owner, 2026-12-08: "use this as a reference for what's seamless, but make there be the text icon that appears at the
// top of each persons head"; "put the money earning aspect to the side and just focus on the social aspect")
if (want('seamless')) {
  console.log('the seamless HUD (a phone, 393 x 852, Saturday 21:00)');
  const { ctx, page, errors } = await open([393, 852], 'quality=high&day=Sat&hour=21&hint=0', true);
  await check('seamless: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); });
  const box = (sel) => H(page, `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { x: b.x, y: b.y, w: b.width, h: b.height, shown: b.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 }; })()`);
  const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const seen = () => H(page, `(() => { const out = []; const walk = (n) => { if (n.nodeType === 3) { const p = n.parentElement, b = p && p.getBoundingClientRect(), cs = p && getComputedStyle(p); if (p && b.width > 0 && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && n.textContent.trim()) out.push(n.textContent.trim()); } else if (n.nodeType === 1 && getComputedStyle(n).display !== 'none') for (const c of n.childNodes) walk(c); }; walk(document.body); return out.join(' • '); })()`);
  await check('seamless: one row at the top (Tonight with the clock, pause; the Mood pill came off 2026-12-16), My car under Tonight (2026-12-09) and the view at the foot; no chip strip; the credit, the pills and the action button clear of each other; no token text in the HUD, the needs, Tonight or the pause sheet', async () => {
    await H(page, `window.__onfoot.pose('door')`); await frames(page, 3);
    const b = {}; for (const id of ['tonight', 'needs', 'menu', 'car', 'viewBtn', 'credit', 'crowd', 'tvchip', 'place', 'act']) b[id] = await box('#' + id);
    // (owner, 2026-12-16: "Get rid of the mood icon too") no Mood pill on the screen at any width
    expect(b.needs === null && !(await H(page, `!!document.getElementById('moodText') || !!document.getElementById('moodDot') || /Mood ·/.test(document.body.innerText)`)), 'the mood pill is still on the screen: ' + JSON.stringify(b.needs));
    const vp = page.viewportSize(), inV = (r) => r.shown && r.x >= 0 && r.y >= 0 && r.x + r.w <= vp.width + 0.5 && r.y + r.h <= vp.height + 0.5;
    // (the on-screen map credit came off 2026-12-16, 173b6cf04: the full credit is in the info sheet; checked only if shown)
    expect(['tonight', 'menu', 'car', 'viewBtn'].every((k) => inV(b[k])) && (!b.credit.shown || inV(b.credit)), JSON.stringify(b));
    expect(!b.crowd.shown && !b.tvchip.shown && !b.place.shown, 'a chip is still on the HUD: ' + JSON.stringify({ crowd: b.crowd, tv: b.tvchip, place: b.place }));
    const top = Math.max(b.tonight.y + b.tonight.h, b.menu.y + b.menu.h);
    // (owner, 2026-12-09: "make the car button somewhere else so it's easier to use that side to walk") My car under
    // Tonight at the top left, 44 px to tap, not at the foot
    expect(top < 80 && b.car.y >= b.tonight.y + b.tonight.h && b.car.y + b.car.h < 150 && b.car.x < vp.width / 2 && b.car.h >= 44 && b.viewBtn.y > vp.height - 100, `top row ends at ${top}; car at ${JSON.stringify(b.car)}, view at ${b.viewBtn.y}`);
    const pairs = [['tonight', 'menu'], ['car', 'viewBtn'], ['car', 'tonight'], ...(b.credit.shown ? [['credit', 'car'], ['credit', 'viewBtn']] : [])];
    if (b.act.shown) pairs.push(['act', 'viewBtn'], ['act', 'car']);
    for (const [p, q] of pairs) expect(!over(b[p], b[q]), `${p} overlaps ${q}: ${JSON.stringify([b[p], b[q]])}`);
    const tonight = await H(page, `document.getElementById('tonight').textContent`);
    expect(/^Tonight›?\s*\w{3} \d\d:\d\d$/.test(tonight.replace(/\s+/g, ' ').trim()) || /Tonight/.test(tonight) && /Sat 21:/.test(tonight), tonight);
    // (owner, 2026-12-08 ~8 PM PT) the view is a 1st | 3rd switch, the lit half pressed
    const view = await H(page, `[document.getElementById('viewBtn').textContent, [...document.querySelectorAll('#viewBtn [data-pv][data-on="true"]')].map((b) => b.textContent).join()]`);
    expect(view[0] === '1st3rd' && /^(1st|3rd|)$/.test(view[1]), JSON.stringify(view));
    const texts = {};
    texts.hud = await seen();
    await H(page, 'window.__onfoot.openNeeds()'); await frames(page, 1); texts.needs = await seen(); await H(page, 'window.__onfoot.closeSheets()');
    await page.click('#tonight'); await frames(page, 1); texts.tonight = await seen();
    // (2026-12-16 repair: "Your needs" is the needs panel's way in on a phone, with the Mood pill gone)
    const tb = {}; for (const id of ['crowd', 'tvchip', 'tonightPeople', 'tonightNeeds']) tb[id] = await box('#' + id);
    expect(['crowd', 'tvchip', 'tonightPeople', 'tonightNeeds'].every((k) => inV(tb[k]) && tb[k].h >= 44), 'Tonight\'s rows: ' + JSON.stringify(tb));
    expect(/Simulated people/.test(texts.tonight) && /VEGA & VINNIE'S/.test(texts.tonight) && /Tonight's three/.test(texts.tonight), texts.tonight.slice(0, 400));
    await page.click('#tvchip'); await frames(page, 1);
    const guide = await H(page, `[document.getElementById('guide').classList.contains('on'), document.getElementById('tonightSheet').classList.contains('on')]`);
    expect(guide[0] && !guide[1], 'the screens row did not open the guide: ' + guide);
    await H(page, 'window.__onfoot.closeSheets()');
    await page.click('#tonight'); await frames(page, 1); await page.click('#tonightNeeds'); await frames(page, 1);
    const needsRow = await H(page, `[document.getElementById('needsSheet').classList.contains('on'), document.getElementById('tonightSheet').classList.contains('on')]`);
    expect(needsRow[0] && !needsRow[1], 'the Your needs row did not open the needs panel: ' + needsRow);
    await H(page, 'window.__onfoot.closeSheets()');
    await page.click('#menu'); await frames(page, 1); texts.pause = await seen(); await H(page, `document.querySelector('#pause [data-close]').click()`);
    const tok = Object.entries(texts).filter(([, t]) => /token/i.test(t)).map(([k, t]) => `${k}: ${(t.match(/.{0,40}token.{0,40}/i) ?? [''])[0]}`);
    expect(!tok.length, 'token text shows: ' + tok.join(' | '));
    return `top row ends at ${top.toFixed(0)} px ("${tonight.replace(/\s+/g, ' ').trim()}", no Mood pill); My car at y ${b.car.y.toFixed(0)} under Tonight, "${view[0]}" at y ${b.viewBtn.y.toFixed(0)}; credit ${b.credit.w.toFixed(0)} x ${b.credit.h.toFixed(0)} at y ${b.credit.y.toFixed(0)}; no "token" in the HUD, the needs, Tonight or the pause sheet`;
  });
  // (owner, 2026-12-09: "make the car button somewhere else so it's easier to use that side to walk";
  // owner-refs/images/vv-legs-passport-2026-12-09/lot-mycar-button.png) the walk stick starts wherever a thumb lands on
  // the left of the screen, so the left lower third holds nothing to tap (above the one-line map credit at the very
  // foot), in first and third person, inside and in the lot; and a touch there walks
  await check('seamless: the left lower third is the walk stick\'s: no button or pill there (My car moved to the top left), and a drag there walks', async () => {
    const vp = page.viewportSize(), zone = { x: 0, y: vp.height * 2 / 3, w: vp.width / 3, h: vp.height / 3 - 26 }, hitsAll = [];
    // (2026-12-16 repair) the reply chips (#chips) are a conversation's answer row, up only while someone waits on your
    // answer: a guest visit (round 7C), and since 2026-12-16 a greeting from a group you look at or the party guest.
    // They come and go on their own real-time clock (a greeting can start while this check runs: the door pose looks
    // at a talking group), so they are left out here and counted; this check is about the standing HUD
    let chipsSeen = 0;
    for (const [pose, v] of [['door', 'first'], ['door', 'third'], ['backdoor', 'third']]) {
      await H(page, `window.__onfoot.pose('${pose}')`); await H(page, `window.__onfoot.view('${v}')`); await frames(page, 3);
      const { hits, chips } = await H(page, `(() => { const z = ${JSON.stringify(zone)}, out = []; let chips = 0; for (const e of document.querySelectorAll('#hud button, #hud [role=button], #hud a, #hud input, [data-passport-pill]')) { const b = e.getBoundingClientRect(), cs = getComputedStyle(e); if (b.width < 1 || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05 || cs.pointerEvents === 'none') continue; if (e.closest('#chips')) { chips++; continue; } if (b.x < z.x + z.w && z.x < b.x + b.width && b.y < z.y + z.h && z.y < b.y + b.height) out.push((e.id || e.className || e.tagName) + ' ' + [b.x, b.y, b.width, b.height].map(Math.round).join(',')); } return { hits: out, chips }; })()`);
      chipsSeen += chips;
      hitsAll.push(...hits.map((h) => `${pose}/${v}: ${h}`));
    }
    expect(!hitsAll.length, 'in the walk stick\'s corner: ' + hitsAll.join('; '));
    // a drag from the middle of that corner walks you (the stick, not a button)
    await H(page, "window.__onfoot.pose('backdoor')"); await H(page, "window.__onfoot.view('third')"); await frames(page, 2);
    const p0 = await H(page, 'window.__onfoot.pos()'), cx = zone.w / 2, cy = zone.y + zone.h / 2;
    const top = await H(page, `(() => { const e = document.elementFromPoint(${cx}, ${cy}); return e ? (e.id || e.tagName) : null; })()`);
    // (a touch, as a thumb: Playwright's mouse is a look drag; the pointer events a finger sends)
    const ev = (type, y) => H(page, `(() => { const t = ${JSON.stringify(type)} === 'pointerdown' ? document.elementFromPoint(${cx}, ${cy}) : window; t.dispatchEvent(new PointerEvent(${JSON.stringify(type)}, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: ${cx}, clientY: ${y}, bubbles: true, cancelable: true })); })()`);
    await ev('pointerdown', cy); await ev('pointermove', cy - 30); await ev('pointermove', cy - 60);
    await frames(page, 12);
    const p1 = await H(page, 'window.__onfoot.pos()'); await ev('pointerup', cy - 60); await frames(page, 2);
    const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    expect(top === 'view' && moved > 0.2, `the corner's top element ${top}; moved ${moved.toFixed(2)} m`);
    return `nothing to tap in x 0-${zone.w.toFixed(0)}, y ${zone.y.toFixed(0)}-${(zone.y + zone.h).toFixed(0)} (3 views${chipsSeen ? `; ${chipsSeen} reply chips up meanwhile, left out` : ''}); the canvas under the thumb; a drag there walked ${moved.toFixed(2)} m`;
  });
  await check('seamless: chat bubbles over heads inside on a Saturday night: some (at most 8), nearest first, each on screen and 44 px to tap, "Talk to <name>"; a tap on one opens that person\'s sheet (name, Talk first, View profile), with every bubble down; View profile opens their card; none overhead', async () => {
    await H(page, `window.__onfoot.pose('door')`); await frames(page, 4);
    // The nearest guest can change while Playwright waits for a moving
    // button to settle. Sample the distances and tap on the same frame.
    const vp = page.viewportSize();
    const { t, npcs } = await page.evaluate(() => {
      const o = window.__onfoot;
      o.freeze(true);
      return { t: o.talkHeads(), npcs: o.npcs() };
    });
    try {
      if (t.shown.length) await page.locator('#talk button.on').first().tap();
    } finally { await H(page, 'window.__onfoot.freeze(false)'); }
    expect(t.shown.length >= 1 && t.shown.length <= 8, `${t.shown.length} bubbles`);
    for (const s of t.shown) {
      expect(s.box[0] >= 0 && s.box[1] >= 0 && s.box[0] + s.box[2] <= vp.width && s.box[1] + s.box[3] <= vp.height && s.box[2] >= 44 && s.box[3] >= 44, 'a bubble off screen or small: ' + JSON.stringify(s));
      expect(/^Talk to \S/.test(s.label), s.label);
    }
    const dist = t.shown.map((s) => { const n = npcs.find((x) => x.id === s.id); return n ? n.dist : null; });
    expect(dist.every((d) => d !== null && d <= 10.5), 'a bubble over someone beyond 10 m: ' + JSON.stringify(dist));
    expect(dist.every((d, i) => i === 0 || dist[i - 1] <= d + 0.6), 'not nearest first: ' + JSON.stringify(dist));
    const first = t.shown[0], name = first.label.replace('Talk to ', '');
    await frames(page, 2);
    const sheet = await H(page, `(() => { const r = document.getElementById('radial'); return { on: r.classList.contains('on'), ps: r.classList.contains('ps'), name: r.querySelector('.pname')?.textContent, rows: [...r.querySelectorAll('.prow')].map((b) => b.dataset.key), lead: r.querySelector('.prow.lead')?.dataset.key, box: (() => { const b = r.querySelector('.psheet')?.getBoundingClientRect(); return b ? [b.x, b.y, b.width, b.height] : null; })() }; })()`);
    const during = await H(page, 'window.__onfoot.talkHeads()');
    expect(sheet.on && sheet.ps && sheet.name === name && sheet.rows.length >= 2 && sheet.rows[sheet.rows.length - 1] === 'card' && sheet.lead === sheet.rows[0], JSON.stringify(sheet));
    expect(sheet.box[1] >= 0 && sheet.box[1] + sheet.box[3] <= vp.height, 'the sheet off screen: ' + sheet.box);
    expect(during.shown.length === 0, `${during.shown.length} bubbles while the sheet is open`);
    const n1 = await shot(page, png('seamless-person-sheet-393x852'));
    await page.click('#radial .info'); await frames(page, 1);
    const card = await H(page, `[document.getElementById('card').classList.contains('on'), document.getElementById('cardTitle').textContent]`);
    expect(card[0] && card[1] === name, 'View profile: ' + card);
    await H(page, `document.querySelector('#card [data-close]').click()`);
    await H(page, 'window.__onfoot.view("overhead")'); await frames(page, 3);
    const top = await H(page, 'window.__onfoot.talkHeads()');
    await H(page, 'window.__onfoot.view("first")'); await frames(page, 3);
    expect(top.shown.length === 0, `${top.shown.length} bubbles overhead`);
    const back = await H(page, 'window.__onfoot.talkHeads()');
    return `${t.shown.length} bubbles (${t.shown.map((s, i) => `${s.label.replace('Talk to ', '')} ${dist[i].toFixed(1)} m`).join(', ')}); the tap on ${name}'s opened their sheet [${sheet.rows.join(', ')}] (${n1}); 0 while open, 0 overhead, ${back.shown.length} back in first person; View profile opened "${card[1]}"`;
  });
  // (owner, 2026-12-08: "make it where any text said pops up for everyone to see") speech bubbles over the speaker's head
  await check('seamless: speech bubbles: a Talk in third person puts your line over your head and their reply over theirs, inside the screen, clear of the top row, the pills and each other; their chat icon down meanwhile; the live region reads "Name: line"; the caption strip steps aside; both gone after their time', async () => {
    await H(page, `window.__onfoot.pose('door')`); await H(page, 'window.__onfoot.view("third")'); await frames(page, 4);
    // (2026-12-08, the main door moved to u 10.3-12.1: the shuffleboard's players are behind you there now, so the guests
    // within the chat icons' 10 m come and go; wait up to about 40 frames for one)
    // (and if still nobody, the standing floor in front of the big screen, the tv-east pose, which is never empty on a
    // Saturday night)
    let t = await H(page, 'window.__onfoot.talkHeads()');
    for (let k = 0; k < 10 && !t.shown.length; k++) { await frames(page, 4); t = await H(page, 'window.__onfoot.talkHeads()'); }
    if (!t.shown.length) { await H(page, `window.__onfoot.pose('tv-east')`); await H(page, 'window.__onfoot.view("third")'); for (let k = 0; k < 10 && !t.shown.length; k++) { await frames(page, 4); t = await H(page, 'window.__onfoot.talkHeads()'); } }
    expect(t.shown.length >= 1, 'nobody to talk to');
    const id = t.shown[0].id;
    await H(page, 'window.__onfoot.speechHold(true)');
    const r = await H(page, `window.__onfoot.interact(${id}, 'talk', { outcome: 'accept' })`);
    expect(r.ok && r.accepted, 'the Talk: ' + JSON.stringify(r).slice(0, 300));
    await frames(page, 4);
    const sp = await H(page, 'window.__onfoot.speech()'), vp = page.viewportSize();
    const mine = sp.shown.find((b) => b.who === 'you'), theirs = sp.shown.find((b) => b.who === `n${id}`);
    expect(mine && theirs, 'bubbles: ' + JSON.stringify(sp));
    expect(r.caption.endsWith(theirs.text) && r.caption.startsWith(theirs.name), `their bubble "${theirs.name}: ${theirs.text}" vs the caption "${r.caption}"`);
    const b = {}; for (const k of ['tonight', 'menu', 'car', 'viewBtn']) b[k] = await box('#' + k);
    // (My car is at the top left since 2026-12-09: the foot is the view switch; the bubbles stay under My car too)
    const topRow = Math.max(b.tonight.y + b.tonight.h, b.menu.y + b.menu.h, b.car.y + b.car.h), foot = b.viewBtn.y;
    for (const q of sp.shown) {
      expect(q.x >= 0 && q.y >= 0 && q.x + q.w <= vp.width && q.y + q.h <= vp.height, 'a bubble off the screen: ' + JSON.stringify(q));
      expect(q.y >= topRow && q.y + q.h <= foot, `a bubble over the top row (${topRow}) or the pills (${foot}): ` + JSON.stringify(q));
    }
    for (let i = 0; i < sp.shown.length; i++) for (let j = i + 1; j < sp.shown.length; j++) expect(!over(sp.shown[i], sp.shown[j]), 'bubbles overlap: ' + JSON.stringify([sp.shown[i], sp.shown[j]]));
    const icons = await H(page, 'window.__onfoot.talkHeads()');
    expect(!icons.shown.some((s) => s.id === id), `${theirs.name}'s chat icon is up beside their bubble`);
    expect(sp.live === `${theirs.name}: ${theirs.text}` && sp.heard.includes(`You: ${mine.text}`), 'the live region: ' + JSON.stringify({ live: sp.live, heard: sp.heard }));
    expect(sp.captionHidden, 'the caption strip still shows the line its bubble shows');
    const s1 = await shot(page, png('seamless-speech-393x852'));
    await H(page, 'window.__onfoot.speechHold(false)');
    await page.waitForTimeout(5600); await frames(page, 3);
    const after = await H(page, 'window.__onfoot.speech()');
    expect(!after.shown.some((q) => q.who === 'you' || q.who === `n${id}`), 'still up after their time: ' + JSON.stringify(after.shown));
    await H(page, 'window.__onfoot.view("first")');
    return `you: "${mine.text}" (${mine.x},${mine.y} ${mine.w}x${mine.h}); ${theirs.name}: "${theirs.text}" (${theirs.x},${theirs.y} ${theirs.w}x${theirs.h}); top row ends ${topRow}, pills from ${foot}; ${sp.shown.length} bubbles, no overlap; ${icons.shown.length} chat icons, not ${theirs.name}'s; live "${sp.live}"; caption stepped aside; ${after.shown.length} bubbles 5.6 s after release (${s1})`;
  });
  // (2026-12-08) your avatar lit like the guests (its LOD 0 had no fill or rim: a black silhouette from behind indoors at
  // night) and the third-person camera framing a conversation (over your shoulder, both heads on screen)
  await check('seamless: a Talk in third person: your LOD 0 has the guests\' fill and rim; the camera eases (not cuts) to an over-the-shoulder framing with both heads on screen and apart, no step over 0.35 m a frame, and eases back after; with reduced motion it cuts', async () => {
    // the check before left its Talk going: end it (replies until it wraps) and let its framing ease out first
    for (let k = 0; k < 4; k++) await H(page, 'window.__onfoot.reply(0)').catch(() => null);
    await H(page, `window.__onfoot.pose('door')`); await H(page, 'window.__onfoot.view("third")'); await frames(page, 4);
    let c0 = await H(page, 'window.__onfoot.talkCam()'), w = 0;
    while (c0.blend > 0 && w++ < 160) { await frames(page, 2); c0 = await H(page, 'window.__onfoot.talkCam()'); }
    expect(c0.blend < 0.001 && c0.avatarLod === 0, 'before the Talk: ' + JSON.stringify(c0));
    expect(c0.filled.lod0 === true && c0.filled.lod1 === true, 'your LOD 0 and LOD 1 fill and rim: ' + JSON.stringify(c0.filled));
    // Icons extend to 10 m. Outside 2.2 m the default interaction hook moves
    // the player immediately, bypassing the approach a real tap would take.
    // Start in speaking range and include the first frame in the step check.
    const startTalk = () => page.evaluate(() => {
      const o = window.__onfoot, p = o.pos(), guests = o.npcs();
      for (const { id } of o.talkHeads().shown) {
        const guest = guests.find(g => g.id === id);
        if (!guest || Math.hypot(guest.u - p.u, guest.v - p.v) > 2.19) continue;
        const before = o.talkCam();
        const r = o.interact(id, 'talk', { outcome: 'accept', place: false });
        const q = o.pos();
        return { id, before, r, moved: Math.hypot(q.lx - p.lx, q.lz - p.lz) };
      }
      return null;
    });
    let start = await startTalk();
    for (const pose of ['door', 'tv-east']) {
      if (start) break;
      if (pose === 'tv-east') await H(page, 'window.__onfoot.pose("tv-east")');
      for (let k = 0; k < 10 && !start; k++) { await frames(page, 4); start = await startTalk(); }
    }
    // (2026-12-16 repair) on a miss, who was near and why no icon (a flake seen on the old build too)
    const why = start ? '' : await page.evaluate(() => { const o = window.__onfoot, p = o.pos(), icons = o.talkHeads().shown.map((t) => t.id), s = o.social?.(0);
      const near = o.npcs().map((n) => ({ n, d: Math.hypot(n.u - p.u, n.v - p.v) })).filter((x) => x.d < 3.5).map(({ n, d }) => `${n.name ?? n.kind + n.id}#${n.id} ${d.toFixed(2)} m${icons.includes(n.id) ? ' icon' : ''}${n.mode && n.mode !== 'live' ? ' ' + n.mode : ''}`);
      return JSON.stringify({ at: [+p.u.toFixed(2), +p.v.toFixed(2)], near, icons, party: s ? [s.party.phase, s.partyAt?.id ?? null] : null, greet: s?.greet.phase ?? null, talk: o.talkCam?.().blend ?? null }); });
    expect(start, 'nobody within speaking distance ' + why);
    const { id, before, r, moved } = start;
    expect(r.ok && r.accepted && !r.walking && moved === 0, 'stationary Talk: ' + JSON.stringify(start).slice(0, 800));
    // the ease in: sampled frame by frame (a sample can span a few frames on this slow browser: the step is per frame)
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    let prev = before, first = null, stepMax = 0, n = 0;
    while (prev.blend < 0.98 && n++ < 60) {
      await frames(page, 1); const c = await H(page, 'window.__onfoot.talkCam()');
      if (first === null) first = c.blend;
      const step = dist(c.cam, prev.cam) / Math.max(1, c.frames - prev.frames);
      expect(step <= 0.35, 'camera jumped during Talk: ' + JSON.stringify({ step, prev, c }));
      stepMax = Math.max(stepMax, step); prev = c;
    }
    expect(first !== null && first < 0.9, `the framing cut in (blend ${first} on the first frames)`);
    expect(prev.blend >= 0.98, `not settled after ${n} samples: ${prev.blend} (them: ${JSON.stringify(prev.them)})`);
    expect(stepMax <= 0.35, `a camera step of ${stepMax.toFixed(3)} m a frame`);
    const vp = page.viewportSize(), on = (q) => q.front && q.x > 0 && q.x < vp.width && q.y > 0 && q.y < vp.height;
    expect(on(prev.youScreen) && on(prev.themScreen), 'a head off the screen: ' + JSON.stringify({ you: prev.youScreen, them: prev.themScreen }));
    const apart = Math.abs(prev.youScreen.x - prev.themScreen.x);
    expect(apart >= 60, `the heads ${apart.toFixed(0)} px apart on the screen (your head covers theirs): ` + JSON.stringify(prev));
    const s1 = await shot(page, png('seamless-talk-frame-393x852'));
    // the ease back: the exchange ends (replies until it wraps) and the 5 s after it run out
    for (let k = 0; k < 4; k++) await H(page, 'window.__onfoot.reply(0)').catch(() => null);
    let back = prev, m = 0, outStep = 0;
    while (back.blend > 0.02 && m++ < 160) { await frames(page, 2); const c = await H(page, 'window.__onfoot.talkCam()'); outStep = Math.max(outStep, dist(c.cam, back.cam) / Math.max(1, c.frames - back.frames)); back = c; }
    expect(back.blend <= 0.02, `still framing the talk after ${m} samples: ${back.blend}`);
    expect(outStep <= 0.35, `a camera step of ${outStep.toFixed(3)} m a frame on the way back`);
    // reduced motion: the framing cuts in
    await H(page, 'window.__onfoot.reducedMotion(true)');
    const r2 = await H(page, `window.__onfoot.interact(${id}, 'talk', { outcome: 'accept', force: true })`);
    await frames(page, 2); const rm = await H(page, 'window.__onfoot.talkCam()');
    await H(page, 'window.__onfoot.reducedMotion(false)');
    for (let k = 0; k < 4; k++) await H(page, 'window.__onfoot.reply(0)').catch(() => null);
    expect(r2.ok, 'the second Talk: ' + JSON.stringify(r2).slice(0, 200));
    // (2026-12-08) 0.9, not 0.99: the cut goes straight to the framing's weight, which is cos^2 of the angle between
    // your facing and them (player.ts wantT); a partner who has shuffled ~12 degrees gives 0.957 (seen after the main
    // door moved, when the nearest guest can be a walker). An ease over two frames is under 0.4 even at a 0.1 s frame
    expect(rm.blend >= 0.9, `reduced motion: blend ${rm.blend} two frames in`);
    await H(page, 'window.__onfoot.view("first")');
    return `fill and rim on LOD 0 and 1; in: first sample ${first}, settled in ${n} samples, step max ${stepMax.toFixed(3)} m/frame; camera ${prev.camToYou} m from you; heads at x ${prev.youScreen.x} and ${prev.themScreen.x} (${apart.toFixed(0)} px apart); back to ${back.blend} in ${m} samples, step max ${outStep.toFixed(3)} m/frame; reduced motion ${rm.blend} after 2 frames (${s1})`;
  });
  // (2026-12-09) the Talk check above failed when the nearest guest was a walker: they accepted and walked on, out of
  // the framing's 3.5 m. A guest you're talking with now stops for it (social.ts heldByYou) and walks on after
  await check('seamless: a walking guest who accepts your Talk stops where they are, facing you, while you talk, and walks on after', async () => {
    for (let k = 0; k < 4; k++) await H(page, 'window.__onfoot.reply(0)').catch(() => null);
    await H(page, 'window.__onfoot.fastForward(6 / 60)');
    const find = () => H(page, `(() => { const L = window.__onfoot.people().list; return L.filter((p) => p.mode === 'live' && p.walking && p.indoor && !p.hidden && p.action !== 'leave').map((p) => ({ id: p.id, u: p.u, v: p.v, action: p.action })); })()`);
    let w = await find(), tries = 0;
    while (!w.length && tries++ < 10) { await H(page, 'window.__onfoot.fastForward(10 / 60)'); w = await find(); }
    expect(w.length > 0, 'no walker inside to talk to');
    let got = null;
    for (const c of w.slice(0, 6)) { const r = await H(page, `window.__onfoot.interact(${c.id}, 'talk', { outcome: 'accept' })`); if (r.ok && r.accepted) { got = c; break; } }
    expect(got, 'no walker took the Talk: ' + JSON.stringify(w.slice(0, 6)));
    const at = async () => (await H(page, `window.__onfoot.people().list.find((p) => p.id === ${got.id})`));
    const a0 = await at();
    await H(page, 'window.__onfoot.fastForward(2 / 60)'); await frames(page, 2);
    const a1 = await at(), cam = await H(page, 'window.__onfoot.talkCam()');
    const moved = Math.hypot(a1.u - a0.u, a1.v - a0.v);
    expect(moved < 0.05, `walked ${moved.toFixed(2)} m during the Talk (${JSON.stringify({ a0, a1 })})`);
    expect(a1.walking, 'their walk was dropped, not paused');
    expect(cam.them !== null, 'the framing lost them: ' + JSON.stringify(cam));
    for (let k = 0; k < 4; k++) await H(page, 'window.__onfoot.reply(0)').catch(() => null);
    await H(page, 'window.__onfoot.fastForward(8 / 60)');
    const a2 = await at(), on = Math.hypot(a2.u - a1.u, a2.v - a1.v);
    expect(on > 0.3 || !a2.walking, `still standing ${on.toFixed(2)} m on after the Talk ended: ${JSON.stringify(a2)}`);
    await H(page, 'window.__onfoot.view("first")');
    return `guest ${got.id} (${got.action}): moved ${moved.toFixed(3)} m in 2 sim s of the Talk, still mid-walk, framed; ${on.toFixed(2)} m on (walking: ${a2.walking}) 8 s after`;
  });
  // ---------------------------------------------------------------- (owner, 2026-12-08 ~1:30 PM PT) the security guard
  const GOUT = path.join(ROOT, 'tests', 'out', 'vv-guard'); mkdirSync(GOUT, { recursive: true });
  const gshot = async (name) => { await frames(page, 1); await page.screenshot({ path: path.join(GOUT, png(name)), timeout: 900000 }); return path.join('tests/out/vv-guard', png(name)); };
  const gshots = [];
  await check('seamless: the security guard stands outside the back door on the lot side during open hours, in a black shirt with SECURITY across the chest and back (on the chest bone), facing you as you come up; shots from the lot by night and by day, third person and first', async () => {
    await H(page, `window.__onfoot.pose('backdoor')`); await frames(page, 4);
    const g = await H(page, 'window.__onfoot.guard()');
    expect(g && g.onDuty && g.visible, 'not on duty at Sat 21:00: ' + JSON.stringify(g));
    expect(g.pos.u > 8.65 && g.pos.u < 10.5 && g.pos.v > 16.6 && g.pos.v < 17.6, 'not beside the back door (u 6.85-8.65) outside the north wall: ' + JSON.stringify(g.pos));
    const sh = g.shirt, rgb = [(sh >> 16) & 255, (sh >> 8) & 255, sh & 255];
    expect(rgb.every((c) => c < 0x30), 'the shirt is not black: #' + sh.toString(16));
    expect(g.lettering.word === 'SECURITY' && g.lettering.front && g.lettering.back && g.lettering.onChestBone, 'lettering: ' + JSON.stringify(g.lettering));
    gshots.push(await gshot('guard-backdoor-night-third'));
    await H(page, 'window.__onfoot.view("first")'); await frames(page, 3); gshots.push(await gshot('guard-backdoor-night-first'));
    await H(page, `window.__onfoot.setClock('Sat', 14)`); await frames(page, 3);
    const gd = await H(page, 'window.__onfoot.guard()');
    expect(gd.onDuty && gd.visible, 'not on duty at Sat 14:00: ' + JSON.stringify(gd));
    gshots.push(await gshot('guard-backdoor-day-first'));
    await H(page, 'window.__onfoot.view("third")'); await frames(page, 3); gshots.push(await gshot('guard-backdoor-day-third'));
    // walking up: he turns to you
    await H(page, `window.__onfoot.pose('backdoor-near')`); await frames(page, 6);
    const near = await H(page, 'window.__onfoot.guard()');
    expect(near.greeted >= 1 && near.distToYou < 3.2 && near.offer, 'no greeting or offer up close: ' + JSON.stringify(near));
    return `at u ${g.pos.u}, v ${g.pos.v} (the back door u 6.85-8.65, the wall's face v ~16.5); shirt #${sh.toString(16).padStart(6, '0')}; ${g.lettering.word} front and back on the chest bone; on duty at 21:00 and 14:00; up close: greeted ${near.greeted}x, ${near.distToYou} m, offer on; ${gshots.join(', ')}`;
  });
  await check('seamless: Show ID: the action pill near him and his sheet\'s first row say Show ID; the pill opens a modal ID card (dialog, focus inside and kept there by Tab, Escape closes) with your name, your avatar\'s photo, a made-up 21+ date of birth, a made-up number, height, eyes, the invented issuer and "Game prop — not a real ID", no real-ID wording; his bubble asks for it, "Hand it over" gets "You\'re good. Enjoy your night." and the card closes', async () => {
    await H(page, `window.__onfoot.pose('backdoor-near')`); await frames(page, 4);
    const act = await H(page, `[document.getElementById('act').classList.contains('on'), document.getElementById('act').textContent]`);
    expect(act[0] && act[1] === 'Show ID', 'the action pill: ' + JSON.stringify(act));
    const sheet = await H(page, 'window.__onfoot.guardSheet()');
    const lead = await H(page, `document.querySelector('#radial .prow.lead')?.dataset.key`);
    expect(sheet && sheet.items[0].key === 'show-id' && sheet.items.some((i) => i.key === 'say') && !sheet.profile && lead === 'show-id', 'his sheet: ' + JSON.stringify(sheet));
    await H(page, `document.querySelector('#radial .x').click()`);
    await H(page, 'window.__onfoot.speechHold(true)');
    await page.click('#act'); await frames(page, 3);
    const card = await H(page, 'window.__onfoot.idCard()'), g = await H(page, 'window.__onfoot.guard()'), cast = await H(page, 'window.__onfoot.cast()');
    const sp = await H(page, 'window.__onfoot.speech()');
    const ask = sp.shown.find((b) => b.name === 'Security');
    expect(ask && /Can I see your ID\?/.test(ask.text), 'his bubble: ' + JSON.stringify(sp.shown));
    expect(card.open && card.role === 'dialog' && card.modal === 'true' && card.focusInside, 'the card: ' + JSON.stringify(card).slice(0, 300));
    const f = card.fields;
    expect(f.name && card.text.includes(f.name) && f.age >= 21 && /^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(f.born) && /^OCR \d{4} \d{4}$/.test(f.idNo) && f.height && f.eyes && f.portrait, 'fields: ' + JSON.stringify(f));
    const born = new Date(`${f.born} 12:00`), now = new Date(), age = now.getFullYear() - born.getFullYear() - ((now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())) ? 1 : 0);
    expect(age === f.age && age >= 21, `born ${f.born} is ${age}, the card says ${f.age}`);
    expect(/Orange Coast Resident Card/.test(card.text) && /Game prop — not a real ID/.test(card.text), card.text);
    const real = /driver'?s? licen[cs]e|\bDL\b|motor vehicles|\bDMV\b|state of|california|united states|\bUSA\b|government|official|federal|real id|identification card|\bseal\b/i;
    const rest = card.text.replace('Game prop — not a real ID', '');   // (the disclaimer itself says "not a real ID")
    expect(!real.test(rest), 'real-ID wording: ' + (rest.match(real) ?? [''])[0]);
    const pic = await H(page, `(() => { const i = document.querySelector('#idCard img.idpic'); return i ? [i.naturalWidth, i.naturalHeight, i.alt] : null; })()`);
    expect(pic && pic[0] > 0 && pic[1] > 0, 'the photo: ' + JSON.stringify(pic));
    const vp = page.viewportSize();
    expect(card.box[0] >= 0 && card.box[1] >= 0 && card.box[0] + card.box[2] <= vp.width && card.box[1] + card.box[3] <= vp.height, 'the card off screen: ' + card.box);
    for (let k = 0; k < 4; k++) await page.keyboard.press('Tab');
    const trapped = await H(page, 'window.__onfoot.idCard().focusInside');
    expect(trapped, 'Tab left the card');
    const s1 = await gshot('idcard-open-393x852-third');
    await H(page, 'window.__onfoot.view("first")'); await frames(page, 3);
    const s2 = await gshot('idcard-open-393x852-first');
    await page.keyboard.press('Escape'); await frames(page, 2);
    const esc = await H(page, 'window.__onfoot.idCard()'), g2 = await H(page, 'window.__onfoot.guard()');
    expect(!esc.open && !g2.idShown, 'Escape: ' + JSON.stringify({ open: esc.open, idShown: g2.idShown }));
    await H(page, 'window.__onfoot.view("third")');
    await H(page, 'window.__onfoot.showId()'); await frames(page, 2);
    await page.click('#idGive'); await frames(page, 2);
    const ok = await H(page, 'window.__onfoot.speech()');
    const good = ok.shown.find((b) => b.name === 'Security');
    expect(good && good.text === "You're good. Enjoy your night.", 'his answer: ' + JSON.stringify(ok.shown));
    await page.waitForTimeout(1400); await frames(page, 2);
    const s3 = await gshot('guard-bubble-393x852-third');
    await H(page, 'window.__onfoot.view("first")'); await frames(page, 3);
    const s4 = await gshot('guard-bubble-393x852-first');
    await H(page, 'window.__onfoot.speechHold(false)');
    const after = await H(page, 'window.__onfoot.idCard()'), g3 = await H(page, 'window.__onfoot.guard()');
    const act2 = await H(page, `document.getElementById('act').classList.contains('on') && document.getElementById('act').textContent === 'Show ID'`);
    expect(!after.open && g3.idShown && g3.checked >= 1 && !g3.offer && !act2, 'after: ' + JSON.stringify({ open: after.open, g3 }));
    await H(page, 'window.__onfoot.view("first")');
    return `pill "${act[1]}"; sheet [${sheet.items.map((i) => i.key).join(', ')}], no profile; "${ask.text}"; card: ${f.name}, born ${f.born} (${f.age}), ${f.idNo}, ${f.height}, ${f.eyes} eyes, issued ${f.issued}, photo ${pic[0]}x${pic[1]}, "${f.issuer}", "${f.note}"; Tab kept focus inside; Escape closed it (not checked); "Hand it over": "${good.text}", closed, idShown, the pill gone; ${[s1, s2, s3, s4].join(', ')}`;
  });
  // ---------------------------------------------------------------- (owner, 2026-12-08 ~2:25 PM PT) free text
  await check('seamless: free text: the chat button at the foot (44 px or more, clear of My car, the view, the action pill and the credit; gone overhead); it opens a one-line box (80 max, focused, Escape cancels); from a guest\'s sheet "Say something" opens it for them; "hey, what\'s the score?" goes up over you, the guest answers in a bubble within 2 s; a masked word shows as ***; a second line inside 1.5 s waits', async () => {
    await H(page, `window.__onfoot.pose('door')`); await H(page, 'window.__onfoot.view("third")'); await frames(page, 4);
    const b = {}; for (const id of ['chatBtn', 'car', 'viewBtn', 'credit', 'act']) b[id] = await box('#' + id);
    expect(b.chatBtn.shown && b.chatBtn.w >= 44 && b.chatBtn.h >= 44, 'the button: ' + JSON.stringify(b.chatBtn));
    for (const k of ['car', 'viewBtn', 'credit', 'act']) if (b[k].shown) expect(!over(b.chatBtn, b[k]), `the chat button overlaps ${k}: ` + JSON.stringify([b.chatBtn, b[k]]));
    await H(page, 'window.__onfoot.view("overhead")'); await frames(page, 2);
    const ov = await box('#chatBtn');
    await H(page, 'window.__onfoot.view("third")'); await frames(page, 2);
    expect(!ov.shown, 'the chat button shows overhead');
    await page.click('#chatBtn'); await frames(page, 1);
    const box1 = await H(page, 'window.__onfoot.chat()');
    expect(box1.box.open && box1.box.focus && box1.box.max === 80 && !box1.button.shown, 'the box: ' + JSON.stringify(box1));
    await page.keyboard.press('Escape'); await frames(page, 1);
    const box2 = await H(page, 'window.__onfoot.chat()');
    expect(!box2.box.open && box2.button.shown, 'Escape did not cancel: ' + JSON.stringify(box2));
    // a guest: their sheet's Say something
    let t = await H(page, 'window.__onfoot.talkHeads()');
    for (let k = 0; k < 10 && !t.shown.length; k++) { await frames(page, 4); t = await H(page, 'window.__onfoot.talkHeads()'); }
    if (!t.shown.length) { await H(page, `window.__onfoot.pose('tv-east')`); await H(page, 'window.__onfoot.view("third")'); for (let k = 0; k < 10 && !t.shown.length; k++) { await frames(page, 4); t = await H(page, 'window.__onfoot.talkHeads()'); } }
    expect(t.shown.length >= 1, 'nobody to talk to');
    const id = t.shown[0].id, name = t.shown[0].label.replace('Talk to ', '');
    const menu = await H(page, `window.__onfoot.personMenu(${id})`);
    expect(menu && menu.items.some((i) => i.key === 'say'), 'no Say something row: ' + JSON.stringify(menu));
    await page.click('#radial .prow[data-key="say"]'); await frames(page, 1);
    const box3 = await H(page, 'window.__onfoot.chat()');
    expect(box3.box.open && box3.box.to === `to ${name}`, 'the box for them: ' + JSON.stringify(box3.box));
    // (headless Chromium shows no keyboard: the box rides on the visual viewport's bottom edge, --kb; a 291 px keyboard is
    // stood in for by setting --kb and a grey band labelled as simulated, for the shot only)
    await H(page, `(() => { const k = document.createElement('div'); k.id = 'fakeKb'; k.textContent = 'keyboard area (simulated in the test)'; k.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:291px;background:#3a3a40;color:#ccc;font:14px system-ui;display:flex;align-items:center;justify-content:center;z-index:6'; document.body.append(k); document.getElementById('chatBox').style.setProperty('--kb', '291px'); })()`);
    await page.keyboard.type("hey, what's the score?");
    const kb1 = await gshot('freetext-box-keyboard-393x852-third');
    await H(page, 'window.__onfoot.view("first")'); await frames(page, 2);
    const kb2 = await gshot('freetext-box-keyboard-393x852-first');
    await H(page, 'window.__onfoot.view("third")'); await frames(page, 1);
    const kbBox = await H(page, `(() => { const r = document.getElementById('chatBox').getBoundingClientRect(); return [r.top, r.bottom]; })()`);
    expect(kbBox[1] <= page.viewportSize().height - 291 + 1, 'the box is under the keyboard: ' + kbBox);
    await H(page, `(() => { document.getElementById('fakeKb')?.remove(); document.getElementById('chatBox').style.setProperty('--kb', '0px'); })()`);
    // The 800 ms reply uses a real timer. A SwiftShader frame can take
    // longer than the lifetime of *both* lines. Leave that timer running
    // while the GPU is idle, then hold the bubble clock for the screenshots.
    await H(page, 'window.__onfoot.freeze(true)');
    let log, lag;
    try {
      await page.keyboard.press('Enter');
      log = (await H(page, 'window.__onfoot.chat()')).log.at(-1);
      expect(log && log.text === "hey, what's the score?" && log.to === name && log.reply, 'the line: ' + JSON.stringify(log));
      let sp = await H(page, 'window.__onfoot.speech()'), w = 0;
      while (!sp.lines.some((l) => l.who === `n${id}` && l.text === log.reply) && w++ < 40) { await page.waitForTimeout(150); sp = await H(page, 'window.__onfoot.speech()'); }
      const mine = sp.lines.find((l) => l.who === 'you'), theirs = sp.lines.find((l) => l.who === `n${id}` && l.text === log.reply);
      expect(mine && mine.text === "hey, what's the score?", 'your line: ' + JSON.stringify(sp.lines));
      expect(theirs, `no reply from ${name}: ` + JSON.stringify(sp.lines));
      lag = (theirs.at - log.t) / 1000;
      expect(lag >= 0.5 && lag <= 2, `the reply came ${lag.toFixed(2)} s after`);
      await H(page, 'window.__onfoot.speechHold(true)');
    } finally { await H(page, 'window.__onfoot.freeze(false)'); }
    await frames(page, 4);
    const sp = await H(page, 'window.__onfoot.speech()');
    const bubMine = sp.shown.find((q) => q.who === 'you'), bubTheirs = sp.shown.find((q) => q.who === `n${id}`);
    expect(bubMine && bubTheirs, 'the two bubbles on screen: ' + JSON.stringify(sp.shown));
    expect(sp.heard.includes("You: hey, what's the score?"), 'the live region: ' + JSON.stringify(sp.heard));
    const b1 = await gshot('freetext-bubbles-393x852-third');
    await H(page, 'window.__onfoot.view("first")'); await frames(page, 3);
    const b2 = await gshot('freetext-bubbles-393x852-first');
    await H(page, 'window.__onfoot.speechHold(false)');
    // the filter and the cooldown
    await page.waitForTimeout(1600);
    const [m, c] = await page.evaluate(() => [
      window.__onfoot.say('what the shit is this'),
      window.__onfoot.say('second line right away'),
    ]);
    expect(m.shown && m.text === 'what the *** is this' && m.masked === 1, 'the filter: ' + JSON.stringify(m));
    expect(!c.shown && c.cooldown, 'the cooldown: ' + JSON.stringify(c));
    await page.waitForTimeout(1600);
    const d = await H(page, `window.__onfoot.say('second line right away')`);
    expect(d.shown, 'after the cooldown: ' + JSON.stringify(d));
    await H(page, 'window.__onfoot.view("first")');
    return `button ${b.chatBtn.w}x${b.chatBtn.h} at (${b.chatBtn.x.toFixed(0)}, ${b.chatBtn.y.toFixed(0)}), clear of the pills; gone overhead; box focused, 80 max, Escape cancels; ${name}'s sheet → "to ${name}"; "${log.text}" (${log.bucket}) → ${name}: "${log.reply}" ${lag.toFixed(2)} s later, both bubbles on screen; live "${sp.live}"; "${m.text}" (masked ${m.masked}); a line 0 s later: cooldown (wait ${c.wait} s), after 1.6 s: shown; ${[kb1, kb2, b1, b2].join(', ')}`;
  });
  await ctx.close().catch(() => {});
}

if (want('vv')) {
  const NAME = "Vega & Vinnie's";   // the display name as the game spells it (a plain apostrophe; the signs letter a typographic one)
  // the group in two runs, each under 20 minutes here (2026-11-23): --vv-walk is the boot, the walk and the Car button
  // right after it (the in-sequence case); --vv-nowalk is everything else (the Car button on a fresh page)
  const walkOnly = process.argv.includes('--vv-walk');
  const vcheck = (name, fn) => (walkOnly ? Promise.resolve() : check(name, fn));
  await vcheck('vv: no "Stoppage Time" left in player-facing text in src/ (comments, the old-names list and test files aside)', async () => {
    const { readdirSync, statSync } = await import('node:fs');
    const walk = (d) => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
    const files = walk(path.join(ROOT, 'src')).filter((f) => /\.(ts|tsx|html|json)$/.test(f) && !/\.test\./.test(f));
    const hits = [];
    for (const f of files) {
      let t = readFileSync(f, 'utf8');
      if (/\.(ts|tsx)$/.test(f)) t = t.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|[^:'"`])\/\/.*$/, '$1')).join('\n');
      if (/\.html$/.test(f)) t = t.replace(/<!--[\s\S]*?-->/g, '');
      t.split('\n').forEach((l, i) => { if (/stoppage\s*time/i.test(l) && !/BAR_OLD_NAMES/.test(l)) hits.push(`${path.relative(ROOT, f)}:${i + 1}`); });
    }
    expect(!hits.length, hits.join(', '));
    return `${files.length} files scanned, none`;
  });
  const old = { v: 1, tokens: 12, visits: 3, firstVisitPaid: true, regularsSeed: 5, friendships: {}, memories: [{ who: 'Rocío', text: 'Beat you at pool at Stoppage Time', t: 1 }], highlights: ["A late winner at Stoppage Time", "Vega & Vinnie's patio"], team: null, favourites: { drink: 'tamarindo', food: 'wings', game: 'pool' }, settings: { autonomy: false, text: 1 }, tonight: null };
  const { ctx, page, errors, bootS } = await open([1280, 720], 'quality=high&day=Sat&hour=15&hint=0', false, `try { localStorage.setItem('oc.onfoot.sportsbar.v1', ${JSON.stringify(JSON.stringify(old))}); } catch {}`);
  await check('vv: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); return `boot ${bootS} s`; });
  await vcheck("vv: the lot's people (2026-12-08): 10 at HD while open (a third closed), every body built, standers and walkers, the walkers moving, nobody standing in a car or off the walk area", async () => {
    await page.waitForFunction(() => window.__onfoot.lotFolk().ready, null, { timeout: 900000, polling: 500 });
    const a = await H(page, 'window.__onfoot.lotFolk()');
    const f0 = await H(page, 'window.__onfoot.frames');
    await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + 40, { timeout: 900000, polling: 300 });
    const b = await H(page, 'window.__onfoot.lotFolk()');
    const open = await H(page, 'window.__onfoot.state?.().open ?? null');
    const n = a.folk.length, stand = a.folk.filter((f) => f.kind === 'stand').length, walk = n - stand;
    expect(n === 10 || n === 3, `${n} people`);
    expect(stand >= 1 && walk >= 1, `${stand} standing, ${walk} walking`);
    const moved = a.folk.filter((f, i) => f.kind === 'walk' && Math.hypot(f.x - b.folk[i].x, f.z - b.folk[i].z) > 0.2).length;
    expect(moved >= 1, 'no walker moved in 40 frames');
    const bad = await H(page, `(() => { const o = window.__onfoot, folk = o.lotFolk().folk, cars = o.parkedColliders?.() ?? []; return folk.filter((f) => f.kind === 'stand' && cars.some((c) => { const dx = f.x - c.ax, dz = f.z - c.az, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; return Math.abs(lx) < c.hx + 0.25 && Math.abs(lz) < c.hz + 0.25; })).length; })()`);
    expect(bad === 0, `${bad} standers inside a parked car's footprint`);
    const cars = await H(page, 'window.__onfoot.parkedColliders().length');
    return `${n} people (${stand} standing, ${walk} walking; open ${open}), ${moved} walkers moved in 40 frames, LODs ${b.folk.map((f) => f.lod).join('')}; none in any of ${cars} parked cars`;
  });
  await vcheck('vv: the display name everywhere on the page: the title, the HUD title, the loading card, the about sheet, the canvas label, the credits', async () => {
    const r = await H(page, `(() => { const t = (s) => document.querySelector(s)?.textContent ?? null;
      return { title: document.title, place: t('#place b'), loading: t('#loading h1'), about: t('#about p'), label: document.getElementById('view').getAttribute('aria-label'), credit: t('#creditFull'), meta: document.querySelector('meta[name=description]').content,
        any: /Stoppage/i.test(document.title + document.body.innerText + [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' ') + document.querySelector('meta[name=description]').content) }; })()`);
    expect(r.title === NAME + ' on Foot', r.title);
    expect(r.place === NAME.toUpperCase(), r.place);
    // (the loading card is gone once the page is up: read it from the built page)
    r.loading = (/<div id="loading"[\s\S]*?<h1>([\s\S]*?)<small>/.exec(readFileSync(PAGE, 'utf8')) ?? [])[1]?.replace(/&amp;/g, '&').replace(/&#39;/g, "'") ?? null;   // (the page writes the plain apostrophe as &#39;)
    expect(r.loading === NAME.toUpperCase(), `loading: ${r.loading}`);
    for (const k of ['about', 'label', 'credit', 'meta']) expect(String(r[k]).toLowerCase().includes(NAME.toLowerCase()), `${k}: ${r[k]}`);
    expect(!r.any, 'Stoppage still in the page text');
    return `title "${r.title}", HUD "${r.place}", loading "${r.loading}"`;
  });
  await vcheck('vv: an old save that names Stoppage Time says Vega & Vinnie\'s (its key stays oc.onfoot.sportsbar.v1)', async () => {
    const s = await H(page, 'window.__onfoot.saveNow()');
    const text = JSON.stringify([s.memories, s.highlights]);
    expect(!/Stoppage/.test(text) && text.includes(NAME) && s.tokens === 12 && s.visits >= 3, text);
    return `memories ${JSON.stringify(s.memories.map((m) => m.text))}, highlights ${JSON.stringify(s.highlights)}, tokens ${s.tokens}`;
  });
  // (owner, 2026-12-08: "reduce the length of the patio by 30%") replaces the 2026-11-16 rule (the inside 3 to 4 times
  // the patio): the patio is 70% of that length, so 70% of that area (its v edges are unchanged)
  await vcheck('vv: the patio is 30% shorter than the 2026-11-16 patio (u 2.05 to 26.95): 70% of its area, within 1% (both areas printed)', async () => {
    const a = await H(page, 'window.__onfoot.areas()'); summary.vvAreas = a;
    const old = ((26.95 - 2.05) * (0.012 * 2.05 + 5.45 + 0.012 * 26.95 + 5.45)) / 2, share = a.patio / old;
    console.log(`        inside ${a.inside} m2, patio ${a.patio} m2 (${(share * 100).toFixed(1)}% of ${old.toFixed(1)}), inside / patio ${a.ratio}`);
    expect(share >= 0.69 && share <= 0.71, `the patio is ${(share * 100).toFixed(1)}% of the old one`);
    return `inside ${a.inside} m2, patio ${a.patio} m2, inside / patio = ${a.ratio}`;
  });
  // (--vv-nowalk leaves the walk out, for a quick re-run of the checks after it; about 15 minutes here)
  if (!process.argv.includes('--vv-nowalk')) await check('vv: the walk from the host stand out the door to your car: one continuous walk, no black or empty frame, no fade, no camera jump, the exposure eased', async () => {
    // (2026-11-23: read back at 640 x 360, so the denser reads at the doors keep the run near 15 minutes here; the
    // 1280 x 720 and phone frames of the walk are the proof shoots')
    await page.setViewportSize({ width: 640, height: 360 }); await frames(page, 2);
    const b = await H(page, "window.__onfoot.walkBegin({ view: 'third' })");
    expect(b.walking && b.toCar, `the Car button didn't start a walk: ${JSON.stringify(b)}`);
    const steps = [];
    // a frame kept every 20 read-backs for the strip (host stand -> door -> walk -> car door); 10 of them kept after
    const kept = [];
    // (2026-11-23, the art review: the camera grazed the door's jamb at the threshold, between two of the 6-step
    // reads) one step a read within 2.2 m of a door, 6 elsewhere
    for (let i = 0; i < 2500; i++) {
      const prev = steps[steps.length - 1], n = prev && prev.doorD < 2.2 ? 1 : 6;
      const r = await H(page, `window.__onfoot.walkStep(${n})`); steps.push(r);
      if (i % 20 === 0 || !r.walking) { const f = `vv-walk-raw-${String(i).padStart(4, '0')}.png`; await page.screenshot({ path: path.join(OUT, f), timeout: 900000 }); kept.push({ i, f, state: r.state, u: r.u, v: r.v, exposure: r.exposure, read: r.read }); }
      if (!r.walking) break;
    }
    const { renameSync, unlinkSync } = await import('node:fs');
    const pick = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((j) => Math.round((j * (kept.length - 1)) / 9)));
    const strip = [];
    kept.forEach((k, j) => { if (pick.has(j)) { const f = `vv-walk-${String(strip.length).padStart(2, '0')}.png`; renameSync(path.join(OUT, k.f), path.join(OUT, f)); strip.push({ ...k, f }); } else unlinkSync(path.join(OUT, k.f)); });
    writeFileSync(path.join(OUT, 'vv-walk-strip.json'), JSON.stringify(strip, null, 1));
    const wl = await H(page, 'window.__onfoot.walkLog()');
    await page.setViewportSize({ width: 1280, height: 720 });
    const last = steps[steps.length - 1];
    const bad = steps.filter((s) => s.read.mean < 12 || s.read.black > 0.6 || s.read.spread < 3);
    const expJump = Math.max(...steps.slice(1).map((s, i) => Math.abs(s.exposure - steps[i].exposure)));
    // the doorway and the walls: within 2 m of a door no frame more than 15% near-black, and nowhere a wall, glass or
    // the hedge wall across more than 30% of the view within 0.45 m of the camera (33 level rays across the view)
    const atDoor = steps.filter((s) => s.doorD < 2);
    const doorBlack = Math.max(...atDoor.map((s) => s.read.black)), nearMax = Math.max(...steps.map((s) => s.cam.nearShare)), clearMin = Math.min(...steps.map((s) => s.cam.clear));
    const flips = wl.states.map((s) => `${s.state}@${s.step}`).join(' ');
    const ms = steps.map((s) => s.renderMs).sort((x, y) => x - y);
    summary.vvWalk = { frames: steps.length, steps: wl.steps, states: wl.states, camJumpMax: wl.camJumpMax, camJumpAt: wl.camJumpAt, playerStepMax: wl.playerStepMax, fade: wl.fadeSeen, minMean: Math.min(...steps.map((s) => s.read.mean)), maxBlack: Math.max(...steps.map((s) => s.read.black)), minSpread: Math.min(...steps.map((s) => s.read.spread)), expJump, door: { frames: atDoor.length, blackMax: doorBlack }, nearShareMax: nearMax, camClearMin: clearMin, renderMs: { median: ms[ms.length >> 1], max: ms[ms.length - 1] }, end: last };
    writeFileSync(path.join(OUT, 'vv-walk-log.json'), JSON.stringify({ begin: b, log: wl, steps }, null, 1));
    console.log(`        ${steps.length} frames over ${wl.steps} steps; states ${flips}; camera's largest step ${wl.camJumpMax} m (you ${wl.playerStepMax} m a step); luma min ${summary.vvWalk.minMean}, near-black share max ${summary.vvWalk.maxBlack}, spread min ${summary.vvWalk.minSpread}; exposure's largest step ${expJump.toFixed(3)}; render ms median ${ms[ms.length >> 1]} (SwiftShader)`);
    expect(last.nearCar, `ended away from the car: ${JSON.stringify(last.pos)}`);
    expect(!bad.length, `black or empty frames: ${JSON.stringify(bad.slice(0, 3))}`);
    expect(!wl.fadeSeen, 'the fade dipped');
    expect(wl.states.some((s) => s.state === 'outside') && wl.states[0].state === 'inside', `states ${flips}`);
    expect(wl.camJumpMax < 0.35, `the camera jumped ${wl.camJumpMax} m in one step (step ${wl.camJumpAt})`);
    expect(expJump < 0.05, `the exposure stepped ${expJump}`);
    expect(atDoor.length > 20 && doorBlack <= 0.15, `within 2 m of a door (${atDoor.length} frames) a frame was ${(doorBlack * 100).toFixed(1)}% near-black`);
    expect(nearMax <= 0.3, `a surface within 0.45 m of the camera covered ${(nearMax * 100).toFixed(0)}% of the view`);
    return `${steps.length} frames, ${flips}; camera step max ${wl.camJumpMax} m; luma >= ${summary.vvWalk.minMean}; at the doors (${atDoor.length} frames) near-black <= ${(doorBlack * 100).toFixed(1)}%; near-camera surface <= ${(nearMax * 100).toFixed(0)}%, camera clearance >= ${clearMin} m; ended at the car door`;
  });
  await check('vv: the Car button walks you out on a path (no jump); a second tap skips to the car door', async () => {
    await H(page, `(() => { const o = window.__onfoot; o.freeze(false); o.camera(null); o.view('third'); const f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; const p = g(6.0, 7.3); o.go(p[0], p[1]); })()`);
    await frames(page, 4);                       // (a few live frames first: the input's press timer starts from a fresh frame)
    const p0 = await H(page, 'window.__onfoot.pos()'), car = await H(page, 'window.__onfoot.yourCar()');
    // (vv-look r3) the sound starts on the tap's pointerup, after the button has read the tap: before it, it hasn't
    // started (the first tap of the page), and the first Car call of the tap must be a walk, never a skip
    const audio0 = await H(page, 'window.__onfoot.audio(false).on'), log0 = (await H(page, 'window.__onfoot.carLog()')).length;
    // a tap on the button as its listeners see it (down and up in one task: a click whose up lands after a slow
    // SwiftShader frame reads as Lot 57's long press, which skips)
    const tap = () => H(page, "(() => { const b = document.getElementById('car'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); })()");
    await tap(); await frames(page, 20);
    const p1 = await H(page, 'window.__onfoot.pos()');
    const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const carLog = await H(page, 'window.__onfoot.carLog()'), audio1 = await H(page, 'window.__onfoot.audio(false).on');
    summary.vvCarButton = { p0, p1, car: car.door, carLog, audio: [audio0, audio1] };
    expect(carLog[log0]?.did === 'walk', `the tap's first Car call was ${JSON.stringify(carLog[log0])} (a fresh page: the sound ${audio0 ? 'had' : "hadn't"} started)`);
    expect(audio1, 'the sound did not start after the tap');
    // (a walk, not a jump: the car door is 37 m away. 20 frames of a slow machine are up to 20 x 6 steps of 1/60 s,
    // 2 s on foot: 2.8 m walking, 6 m at a jog. 3.01 m was measured on a loaded machine, 2026-12-01, against the old
    // bound of 3 m; the bound is 8 m)
    expect(p1.moving && moved < 8, `after a tap: moving ${p1.moving}, ${moved.toFixed(2)} m (a jump?); from ${JSON.stringify([p0.x, p0.z])} (${(Math.hypot(p0.x - car.door.x, p0.z - car.door.z)).toFixed(2)} m from the car door) to ${JSON.stringify([p1.x, p1.z])}; Car calls ${JSON.stringify(carLog)}`);
    await tap(); await frames(page, 3);
    const p2 = await H(page, 'window.__onfoot.pos()'), dDoor = Math.hypot(p2.x - car.door.x, p2.z - car.door.z);
    expect(!p2.moving && dDoor < 0.6, `after the second tap: ${dDoor.toFixed(2)} m from the car door, moving ${p2.moving}`);
    const calls = (await H(page, 'window.__onfoot.carLog()')).slice(-2).map((c) => c.did).join(' then ');
    return `sound before the tap ${audio0 ? 'on' : 'off'}, after it ${audio1 ? 'on' : 'off'}; first tap: ${carLog[log0].did}, walking, ${moved.toFixed(2)} m in 20 frames (from ${(Math.hypot(p0.x - car.door.x, p0.z - car.door.z)).toFixed(2)} m off the car door); second tap: at the car door (${dDoor.toFixed(2)} m); Car calls: ${calls}`;
  });
  // (owner, 2026-12-09: "Fix the weird leg movement"; owner-refs/images/vv-legs-passport-2026-12-09/) your blocky driver's
  // walk and jog (a full push of the phone's stick outside), unrendered from the back door into the lot, at 60 frames a
  // second and at 15 (a slow phone: 4 sim steps a frame, the avatar once a frame), then stopped; and the lot's walkers,
  // who share the animator. The numbers (tests/onfoot/gait-metrics.mjs): the feet under the hips (not slanting in, never
  // crossing), each leg's swing either side of straight down (it hung 46 degrees behind at a jog), the swing centred
  // under the body, a planted foot not sliding, the knees bending forward, opposite arm and leg, the same stride at
  // 15 frames a second as at 60, and a still, square stance once stopped
  await vcheck('vv: the walk cycle (2026-12-09): legs under the hips and swinging about straight down, feet planted, knees forward, opposite arm and leg, the same at 15 fps, a clean stop; the faster pace inside (2.2 m/s, off: 1.4); the lot\'s walkers too', async () => {
    const { gaitMetrics, bodyFrame: loc } = await import('./onfoot/gait-metrics.mjs');
    const start = () => H(page, "(() => { const o = window.__onfoot; o.freeze(true); o.pose('backdoor'); o.setClock('Sun', 12.5); o.view('third'); const y = o.pos().yaw; o.look(y * 180 / Math.PI + 180, -6); o.freeze(true); return o.pos(); })()");
    const out = {}, bad = [];
    for (const [gait, stick, want] of [['walk', { x: 0, y: 0.8 }, 1.4], ['jog', { x: 0, y: 1 }, 3.0]]) {
      await start();
      await H(page, `window.__onfoot.gaitSample(${JSON.stringify(stick)}, 36, 1)`);                          // getting going
      const m60 = gaitMetrics(await H(page, `window.__onfoot.gaitSample(${JSON.stringify(stick)}, 72, 1)`), 1 / 60);
      await start();
      await H(page, `window.__onfoot.gaitSample(${JSON.stringify(stick)}, 36, 4)`);
      const m15 = gaitMetrics(await H(page, `window.__onfoot.gaitSample(${JSON.stringify(stick)}, 72, 4)`), 4 / 60);
      // stopped: 1.5 s, the last half second read
      const st = (await H(page, 'window.__onfoot.gaitSample({ x: 0, y: 0 }, 90, 1)')).slice(-30);
      let still = 0, off = 0;
      for (let i = 0; i < st.length; i++) for (const k of ['L', 'R']) {
        const a = st[i].j['foot' + k], T = loc(st[i], st[i].j['thigh' + k]), A = loc(st[i], a);
        off = Math.max(off, Math.abs(A.f), Math.abs(A.l - T.l));
        if (i) { const b = st[i - 1].j['foot' + k]; still = Math.max(still, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
      }
      out[gait] = { m60, m15, stop: { still: +still.toFixed(4), off: +off.toFixed(3) } };
      for (const [tag, m] of [['60fps', m60], ['15fps', m15]]) {
        if (Math.abs(m.speed - want) > 0.2 * want) bad.push(`${gait} ${tag}: ground speed ${m.speed} m/s, not ${want} (the walk ran into something)`);
        if (m.inward > 0.02) bad.push(`${gait} ${tag}: a foot ${m.inward} m in from under its hip`);
        if (m.cross < 0.15) bad.push(`${gait} ${tag}: the feet ${m.cross} m apart across the body`);
        if (m.back > 33 || m.fwd > 33) bad.push(`${gait} ${tag}: a leg ${m.back} degrees behind / ${m.fwd} ahead of straight down`);
        if (Math.abs(m.asym) > 7) bad.push(`${gait} ${tag}: the swing ${m.asym} degrees more behind than ahead`);
        if (m.slide > 0.006) bad.push(`${gait} ${tag}: a planted foot slid ${m.slide} m in a step`);
        if (m.kneeBack > 0.004) bad.push(`${gait} ${tag}: a knee ${m.kneeBack} m behind the hip-ankle line`);
        if (m.armLeg > -0.5) bad.push(`${gait} ${tag}: arm and leg together (correlation ${m.armLeg})`);
      }
      if (Math.abs(m15.back - m60.back) > 6 || Math.abs(m15.fwd - m60.fwd) > 6) bad.push(`${gait}: 15 fps ${m15.back}/${m15.fwd} degrees against 60 fps ${m60.back}/${m60.fwd}`);
      if (still > 0.001 || off > 0.04) bad.push(`${gait}: stopped, a foot moved ${still} m in a step or sat ${off} m off under its hip`);
    }
    // (owner, 2026-12-09: "Make walking faster an option while inside too") inside, the stick at its edge: a brisk walk
    // (2.2 m/s) with Faster inside on (the default), a walk (1.4) with it off; the legs matched at the brisk pace too.
    // (The walks group's stick walks run a third of their legs at the faster pace, inside and out, against the colliders)
    {
      const inside = () => H(page, "(() => { const o = window.__onfoot; o.freeze(true); o.pose('tv-east'); o.setClock('Sun', 12.5); o.view('third'); o.freeze(true); return o.pos(); })()");
      const p0 = await inside(), pace0 = await H(page, 'window.__onfoot.pace()');
      await H(page, 'window.__onfoot.gaitSample({ x: 0, y: 1 }, 36, 1)');
      const mB = gaitMetrics(await H(page, 'window.__onfoot.gaitSample({ x: 0, y: 1 }, 72, 1)'), 1 / 60), inB = (await H(page, 'window.__onfoot.pos()')).indoors;
      await inside(); await H(page, 'window.__onfoot.pace(false)');
      await H(page, 'window.__onfoot.gaitSample({ x: 0, y: 1 }, 36, 1)');
      const mW = gaitMetrics(await H(page, 'window.__onfoot.gaitSample({ x: 0, y: 1 }, 72, 1)'), 1 / 60);
      await H(page, 'window.__onfoot.pace(true)');
      out.inside = { start: { u: p0.u, v: p0.v, indoors: p0.indoors }, pace: pace0, brisk: mB, paceOff: mW, stillInside: inB };
      if (!p0.indoors || !inB) bad.push(`inside: the pose or the brisk walk was not indoors (${p0.indoors}, ${inB})`);
      if (!pace0.briskInside || pace0.pressed !== 'on') bad.push(`inside: Faster inside not on by default (${JSON.stringify(pace0)})`);
      if (Math.abs(mB.speed - 2.2) > 0.25) bad.push(`inside: the brisk walk at ${mB.speed} m/s, not 2.2`);
      if (Math.abs(mW.speed - 1.4) > 0.15) bad.push(`inside: with Faster inside off, ${mW.speed} m/s, not a 1.4 walk`);
      if (mB.inward > 0.02 || mB.cross < 0.15 || mB.back > 33 || mB.fwd > 33 || Math.abs(mB.asym) > 7 || mB.slide > 0.006 || mB.kneeBack > 0.004 || mB.armLeg > -0.5) bad.push(`inside brisk: ${JSON.stringify(mB)}`);
    }
    // the lot's walkers (the same animator): 10 s of the lot, each walker's walk from its 30th frame on a path
    // (each walker's longest unbroken run on a path: a walker pausing at a stall's end drops out of the sample)
    const longest = (w) => { let best = [], cur = []; for (let i = 0; i < w.length; i++) { if (w[i]) cur.push(w[i]); else cur = []; if (cur.length > best.length) best = cur.slice(); } return best.slice(30); };
    const ws = (await H(page, 'window.__onfoot.walkerSample(600, 1)')).map(longest).filter((w) => w.length >= 90);
    // the straight stretches (heading steady within 0.03 rad over 20 frames, 45 frames or more) get the avatar's limits;
    // the whole run, corners and all, only that the feet never cross
    const dh = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const straights = (w) => { const segs = []; let cur = []; for (let i = 0; i < w.length; i++) { const ok = i >= 20 && dh(w[i].heading, w[i - 20].heading) < 0.03 && (i + 20 >= w.length || dh(w[i + 20].heading, w[i].heading) < 0.03); if (ok) cur.push(w[i]); else { if (cur.length >= 45) segs.push(cur); cur = []; } } if (cur.length >= 45) segs.push(cur); return segs; };
    out.walkers = ws.map((w) => ({ all: gaitMetrics(w, 1 / 60), straight: straights(w).map((sg) => gaitMetrics(sg, 1 / 60)) }));
    let nStraight = 0;
    for (const [i, { all, straight }] of out.walkers.entries()) {
      if (all.cross < 0.05 || all.kneeBack > 0.004) bad.push(`walker ${i} (whole run): ${JSON.stringify(all)}`);
      for (const m of straight) { nStraight++; if (m.inward > 0.02 || m.cross < 0.12 || m.back > 33 || m.fwd > 33 || m.kneeBack > 0.004) bad.push(`walker ${i} straight: ${JSON.stringify(m)}`); }
    }
    if (!nStraight) bad.push('no straight walker stretch to measure');
    await H(page, 'window.__onfoot.freeze(false)');
    summary.vvGait = out;
    expect(!bad.length, bad.join('; ') + ' | ' + JSON.stringify(out));
    const f = (m) => `${m.back}/${m.fwd} deg, in ${m.inward} m, slide ${m.slide} m`;
    return `walk ${f(out.walk.m60)} (15 fps ${f(out.walk.m15)}); jog ${f(out.jog.m60)} (15 fps ${f(out.jog.m15)}); stopped still; inside brisk ${out.inside.brisk.speed} m/s ${f(out.inside.brisk)}, Faster inside off ${out.inside.paceOff.speed} m/s; ${out.walkers.length} lot walkers checked (${out.walkers.reduce((a, w) => a + w.straight.length, 0)} straight stretches; corners: feet never cross)`;
  });
  await vcheck('vv: a lost WebGL context (WEBGL_lose_context) comes back and the venue is not black afterwards', async () => {
    const before = await H(page, "(() => { const o = window.__onfoot; o.freeze(true); o.camera(null); o.view('third'); return o.readFrame(); })()");
    await H(page, "(() => { const gl = document.getElementById('view').getContext('webgl2'); window.__lc = gl.getExtension('WEBGL_lose_context'); window.__lc.loseContext(); })()");
    await page.waitForFunction(() => window.__onfoot.context().lost >= 1, null, { timeout: 60000 });
    await H(page, 'window.__lc.restoreContext()');
    await page.waitForFunction(() => window.__onfoot.context().restored >= 1, null, { timeout: 120000 });
    const after = await H(page, "(() => { const o = window.__onfoot; o.readFrame(); return o.readFrame(); })()");
    const c = await H(page, 'window.__onfoot.context()');
    await H(page, 'window.__onfoot.freeze(false)');
    expect(!c.isLost && after.mean > 15 && after.black < 0.5 && after.mean > before.mean * 0.6, `before ${JSON.stringify(before)}, after ${JSON.stringify(after)}, ${JSON.stringify(c)}`);
    return `luma ${before.mean} before, ${after.mean} after (near-black ${after.black}); lost ${c.lost}, restored ${c.restored}`;
  });
  await ctx.close().catch(() => {});
  await closeAll();
}

// ------------------------------------------------------------------------------------------------ HD on a phone
// (owner, 2026-12-08: HD graphics drew the bar black on the iPhone, live v51, Sun 12:30). An iPhone as Playwright
// emulates it (393 x 660, touch: the page boots at Low, as on the phone) with the WebGL limits an iPhone has stood in by
// an init script (no OES_texture_float_linear; MAX_TEXTURE_SIZE 4096, MAX_SAMPLES 4, MAX_FRAGMENT_UNIFORM_VECTORS 224,
// MAX_TEXTURE_IMAGE_UNITS 16). SwiftShader can't make the Apple GPU's NaN itself (its pow() of a negative base isn't
// NaN), so the render guard is proved with a NaN written on purpose (poisonFrame), and the HDR frame is read back for
// non-finite pixels at each preset.
const iosLimits = (deny) => `(${((DENY) => {
  const off = new Set(DENY);
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
    const ge = C.prototype.getExtension, gp = C.prototype.getParameter, gs = C.prototype.getSupportedExtensions;
    C.prototype.getExtension = function (n) { return off.has(n) ? null : ge.call(this, n); };
    C.prototype.getSupportedExtensions = function () { return (gs.call(this) ?? []).filter((n) => !off.has(n)); };
    C.prototype.getParameter = function (q) {
      const v = gp.call(this, q);
      if (q === this.MAX_TEXTURE_SIZE) return Math.min(v, 4096);
      if (q === 0x8D57) return Math.min(v, 4);                                  // MAX_SAMPLES
      if (q === this.MAX_FRAGMENT_UNIFORM_VECTORS) return Math.min(v, 224);
      if (q === this.MAX_TEXTURE_IMAGE_UNITS) return Math.min(v, 16);
      return v;
    };
  }
}).toString()})(${JSON.stringify(deny)})`;
if (want('hdsafe')) {
  console.log('HD and Ultra on a phone (iPhone 14 Pro emulated, iOS WebGL limits, Sun 12:30 inside the bar)');
  const { ctx, page, errors } = await open([393, 660], 'hint=0', true, iosLimits(['OES_texture_float_linear']));
  const inside = (q) => H(page, `(async () => { const o = window.__onfoot; const s = await o.switchSheet(${JSON.stringify(q)}); o.pose('door'); o.setClock('Sun', 12.5); o.view('third'); o.readFrame(); return { s, f: o.readFrame(), hdr: o.hdrProbe(), h: o.renderHealth() }; })()`);
  await check('hdsafe: the phone boots at Low; HD and Ultra (as chosen on the pause sheet) draw the bar inside at Sun 12:30, third person at the door: not black, no NaN or Inf in the HDR frame, no step-down, no console errors', async () => {
    const boot = await H(page, 'window.__onfoot.renderHealth().quality');
    const out = {};
    for (const q of ['hd', 'ultra']) {
      const r = await inside(q); await frames(page, 4);
      const h = await H(page, 'window.__onfoot.renderHealth()');
      out[q] = { mean: r.f.mean, black: r.f.black, nan: r.hdr.nan, inf: r.hdr.inf, max: +r.hdr.max.toFixed(2), checks: h.checks, steps: h.steps.length, quality: h.quality };
      await shot(page, png(`hdsafe-${q}-door-sun1230-393x660`));
      expect(h.quality === q && !h.steps.length, `${q}: the guard stepped down: ${JSON.stringify(h)}`);
      expect(r.f.mean > 15 && r.f.black < 0.5, `${q}: the frame is black: ${JSON.stringify(r.f)}`);
      expect(r.hdr.nan === 0 && r.hdr.inf === 0, `${q}: non-finite pixels in the HDR frame: ${JSON.stringify(r.hdr)}`);
    }
    const night = await H(page, "(() => { const o = window.__onfoot; o.setClock('Sat', 21); o.readFrame(); return { f: o.readFrame(), hdr: o.hdrProbe() }; })()");
    expect(night.hdr.nan === 0 && night.hdr.inf === 0 && night.f.black < 0.6, `Ultra, Sat 21:00: ${JSON.stringify(night)}`);
    expect(boot === 'low', `booted at ${boot}, not Low`);
    expect(!errors.length, errors.join(' | '));
    summary.hdsafe = { boot, ...out, ultraNight: { mean: night.f.mean, nan: night.hdr.nan } };
    return `booted ${boot}; HD luma ${out.hd.mean} (near-black ${out.hd.black}, NaN ${out.hd.nan}, Inf ${out.hd.inf}); Ultra luma ${out.ultra.mean} (near-black ${out.ultra.black}, NaN ${out.ultra.nan}, Inf ${out.ultra.inf}); Ultra Sat 21:00 luma ${night.f.mean}, NaN ${night.hdr.nan}; guard checks ${out.ultra.checks}, no step-down`;
  });
  await check('hdsafe: the render guard: a NaN written into the HDR frame (as the cones did on the iPhone) turns it black; the page steps Ultra to HD and HD to Low by itself and says so in a toast, and the frame is drawn again', async () => {
    const steps = [];
    for (const [from, to] of [['ultra', 'hd'], ['hd', 'low']]) {
      await H(page, `(async () => { const o = window.__onfoot; o.poisonFrame(false); await o.switchSheet(${JSON.stringify(from)}); o.pose('door'); o.setClock('Sun', 12.5); o.view('third'); })()`);
      await frames(page, 2);
      const n0 = (await H(page, 'window.__onfoot.renderHealth()')).steps.length;
      await H(page, 'window.__onfoot.poisonFrame(true)');
      const black = await H(page, 'window.__onfoot.readFrame()');
      await page.waitForFunction(([k, q]) => { const h = window.__onfoot.renderHealth(); return h.steps.length > k && h.quality === q && !document.getElementById('busy').classList.contains('on'); }, [n0, to], { timeout: T, polling: 300 });
      await frames(page, 2);
      const h = await H(page, 'window.__onfoot.renderHealth()'), f = await H(page, 'window.__onfoot.readFrame()');
      const st = h.steps[h.steps.length - 1];
      expect(black.black > 0.9, `${from}: the NaN didn't black the frame (the test's premise): ${JSON.stringify(black)}`);
      expect(st.from === from && st.reason === 'black', `${from}: ${JSON.stringify(h.steps)}`);
      expect(new RegExp(`^${from === 'ultra' ? 'Ultra' : 'HD'} graphics couldn't draw on this device \\(the picture came out black\\), so we switched to ${to === 'hd' ? 'HD' : 'Low'}\\.$`).test(h.toast), `toast: ${h.toast}`);
      expect(f.mean > 15 && f.black < 0.5, `${from} to ${to}: still black: ${JSON.stringify(f)}`);
      steps.push(`${from} (near-black ${black.black}) to ${h.quality}, luma ${f.mean}, "${h.toast}"`);
    }
    await shot(page, png('hdsafe-guard-toast-393x660'));
    await H(page, 'window.__onfoot.poisonFrame(false)');
    return steps.join('; ');
  });
  await ctx.close().catch(() => {});
  await check('hdsafe: a device with no float colour buffers (EXT_color_buffer_float and _half_float off): choosing HD steps back to Low with a toast (its render targets), not a black screen at HD', async () => {
    const o2 = await open([393, 660], 'hint=0', true, iosLimits(['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear']));
    try {
      await H(o2.page, "window.__onfoot.switchSheet('hd')");
      await o2.page.waitForFunction(() => { const h = window.__onfoot.renderHealth(); return h.steps.length > 0 && h.quality === 'low' && !document.getElementById('busy').classList.contains('on'); }, null, { timeout: T, polling: 300 });
      const h = await H(o2.page, 'window.__onfoot.renderHealth()');
      expect(!h.floatTargets && h.steps[0].from === 'hd' && h.steps[0].reason === 'target', JSON.stringify(h));
      expect(/^HD graphics couldn't draw on this device \(its render targets are not supported\), so we switched to Low\.$/.test(h.toast), h.toast);
      return `float targets ${h.floatTargets}; ${JSON.stringify(h.steps)}; "${h.toast}"`;
    } finally { await o2.ctx.close().catch(() => {}); }
  });
  await closeAll();
}

// ------------------------------------------------------------------------------------------------ the settings sheet
// (owner, 2026-12-08 ~8 PM PT, owner-refs/DECISIONS.md "settings style, a steady crowd, a 1st/3rd person button"; style
// ref owner-refs/images/vv-settings-2026-12-08/settings-menu-style.png) the pause sheet as Settings: row cards with the
// current values, a page for each with "‹ Settings" back, Resume game; the 1st | 3rd switch at the foot. Shots in
// tests/out/vv-settings/
if (want('vvsettings')) {
  console.log('the settings sheet and the 1st | 3rd switch (a phone, 393 x 852, Saturday 21:00)');
  const SOUT = path.join(ROOT, 'tests', 'out', 'vv-settings');
  mkdirSync(SOUT, { recursive: true });
  const sshot = async (page, name) => { await frames(page, 1); await page.screenshot({ path: path.join(SOUT, name), timeout: 900000 }); return path.join(SOUT, name); };
  const { ctx, page, errors } = await open([393, 852], 'quality=low&day=Sat&hour=21&hint=0', true);
  await check('vvsettings: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); });
  const S = () => H(page, 'window.__onfoot.settings()');
  const vp = page.viewportSize();
  const inV = (b) => b[0] >= 0 && b[1] >= 0 && b[0] + b[2] <= vp.width + 0.5 && b[1] + b[3] <= vp.height + 0.5;
  await check('vvsettings: the pause button opens "Settings": four row cards (Camera & graphics, Game clock, Sound, Accessibility) with the current values in grey, then People here and About this place, and Resume game; every row and Resume 44 px or more and on screen; the focus on the first row', async () => {
    await H(page, `window.__onfoot.pose('door')`); await frames(page, 2);
    await page.click('#menu'); await frames(page, 1);
    const s = await S();
    expect(s.on && s.page === 'main' && s.title === 'Settings', JSON.stringify(s));
    const titles = s.rows.map((r) => r.title);
    expect(titles.join('|') === 'Camera & graphics|Game clock|Sound|Accessibility|People here|About this place', titles.join('|'));
    const sub = Object.fromEntries(s.rows.map((r) => [r.title, r.sub]));
    expect(/^First person · Low$/.test(sub['Camera & graphics']), sub['Camera & graphics']);
    expect(/^Saturday · 21:00$/.test(sub['Game clock']), sub['Game clock']);
    expect(sub.Sound === 'Room, TVs, music & effects', sub.Sound);
    expect(/^(Small|Medium|Large) text · (Full|Reduced) motion$/.test(sub.Accessibility), sub.Accessibility);
    for (const r of s.rows) expect(r.box[3] >= 44 && inV(r.box), 'a row: ' + JSON.stringify(r));
    expect(s.resume[3] >= 44 && inV(s.resume), 'Resume: ' + s.resume);
    expect(/Camera & graphics/.test(s.focus), 'focus: ' + s.focus);
    const n = await sshot(page, 'settings-main-393x852.png');
    return `${s.rows.map((r) => `${r.title} "${r.sub}" (${r.box[3]} px)`).join('; ')}; Resume ${s.resume[2]}x${s.resume[3]} at y ${s.resume[1]}; focus "${s.focus}"; ${n}`;
  });
  const pages = [['cam', 'Camera & graphics', 'camera'], ['clock', 'Game clock', 'clock'], ['sound', 'Sound', 'sound'], ['a11y', 'Accessibility', 'accessibility'], ['about', 'About this place', 'about']];
  await check('vvsettings: each row opens its own page with "‹ Settings" back (focused) and its big title; the page holds the controls that moved there; back (and Escape) returns to the first page with the focus on the row, Escape there closes the sheet', async () => {
    const out = [];
    for (const [id, title, shotName] of pages) {
      await page.click(`#pause [data-open="${id}"]`); await frames(page, 1);
      const s = await S();
      expect(s.page === id && s.title === title && s.back && /Settings/.test(s.focus), `${id}: ` + JSON.stringify({ page: s.page, title: s.title, back: s.back, focus: s.focus }));
      const has = await H(page, `(() => { const p = document.querySelector('#sp-${id}'); const q = (sel) => !!p.querySelector(sel); return { segView: q('#segView [data-v="overhead"]'), top: p.querySelector('#segView [data-v="overhead"]')?.textContent ?? null, segQ: q('#segQ'), segClock: q('#segClock'), day: q('#day'), hour: q('#hour'), sliders: [...p.querySelectorAll('input[type=range][id^="mix-"]')].map((e) => [p.querySelector('label[for="' + e.id + '"]').textContent, e.value, document.getElementById('mixv-' + e.id.slice(4)).textContent]), segText: q('#segText'), segMotion: q('#segMotion'), segHints: q('#segHints'), three: q('#pauseThree'), credit: /OpenStreetMap/.test(p.textContent), small: [...p.querySelectorAll('button, input, select')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height < 44; }).map((e) => e.id || e.textContent) }; })()`);
      if (id === 'cam') expect(has.segView && has.top === 'Top view' && has.segQ, JSON.stringify(has));
      if (id === 'clock') expect(has.segClock && has.day && has.hour, JSON.stringify(has));
      if (id === 'sound') expect(has.sliders.map((x) => x[0]).join('|') === 'Room ambience|TV volume|Music|Sound effects' && has.sliders.every((x) => x[2] === `${x[1]}%`), JSON.stringify(has.sliders));
      if (id === 'a11y') expect(has.segText && has.segMotion && has.segHints, JSON.stringify(has));
      if (id === 'about') expect(has.three && has.credit, JSON.stringify(has));
      expect(!has.small.length, `${id}: targets under 44 px: ${has.small.join(', ')}`);
      const n = await sshot(page, `settings-${shotName}-393x852.png`);
      if (id === 'sound') { await page.keyboard.press('Escape'); } else await page.click('#pause .spage:not([hidden]) [data-back]');
      await frames(page, 1);
      const b = await S();
      expect(b.on && b.page === 'main' && b.focus.startsWith(title), `${id}: back: ` + JSON.stringify({ on: b.on, page: b.page, focus: b.focus }));
      out.push(`${title} (${id === 'sound' ? has.sliders.map((x) => `${x[0]} ${x[2]}`).join(', ') + '; back by Escape' : 'back by ‹ Settings'}) ${path.basename(n)}`);
    }
    await page.keyboard.press('Escape'); await frames(page, 1);
    const c = await S();
    expect(!c.on, 'Escape on the first page left the sheet open');
    return out.join('; ') + '; Escape on the first page closed it';
  });
  await check('vvsettings: the grey lines follow the controls (Third person, then Top view; Sunday 12:30; Large text, reduced motion); a Sound slider moves its % and the real bus gain; Top view from the camera page; Resume game closes the sheet and the game runs again', async () => {
    await page.click('#menu'); await frames(page, 1);
    await page.click('#pause [data-open="cam"]'); await page.click('#segView [data-v="third"]'); await frames(page, 1);
    const v1 = await S();
    await page.click('#segView [data-v="overhead"]'); await frames(page, 1);
    const v2 = await S();
    await page.click('#segView [data-v="first"]'); await frames(page, 1);
    await page.click('#pause .spage:not([hidden]) [data-back]');
    await page.click('#pause [data-open="clock"]');
    await page.click('#segClock [data-c="set"]');
    await page.selectOption('#day', '0');
    await H(page, `(() => { const h = document.getElementById('hour'); h.value = '12.5'; h.dispatchEvent(new Event('input', { bubbles: true })); })()`); await frames(page, 1);
    await page.click('#pause .spage:not([hidden]) [data-back]');
    await page.click('#pause [data-open="sound"]');
    await H(page, `(() => { const h = document.getElementById('mix-room'); h.value = '75'; h.dispatchEvent(new Event('input', { bubbles: true })); })()`); await frames(page, 1);
    const pct = await H(page, `document.getElementById('mixv-room').textContent`), mix = await H(page, 'window.__onfoot.audio(false).mix');
    await page.click('#pause .spage:not([hidden]) [data-back]');
    await page.click('#pause [data-open="a11y"]');
    await page.click('#segText [data-t="2"]'); await page.click('#segMotion [data-m="reduced"]'); await frames(page, 1);
    await page.click('#pause .spage:not([hidden]) [data-back]'); await frames(page, 1);
    const s = await S(), sub = Object.fromEntries(s.rows.map((r) => [r.title, r.sub]));
    await page.click('#pause [data-open="a11y"]'); await page.click('#segText [data-t="1"]'); await page.click('#segMotion [data-m="full"]'); await page.click('#pause .spage:not([hidden]) [data-back]'); await frames(page, 1);
    const s2 = await S(), sub2 = Object.fromEntries(s2.rows.map((r) => [r.title, r.sub]));
    expect(/^Third person · /.test(v1.rows[0].sub) && v1.view === 'third' && v2.view === 'overhead' && /^Top view · /.test(v2.rows[0].sub), `views: ${v1.view} "${v1.rows[0].sub}", ${v2.view} "${v2.rows[0].sub}"`);
    expect(sub['Game clock'] === 'Sunday · 12:30', sub['Game clock']);
    expect(sub.Accessibility === 'Large text · Reduced motion' && sub2.Accessibility === 'Medium text · Full motion', `${sub.Accessibility} / ${sub2.Accessibility}`);
    expect(pct === '75%' && Math.abs(mix.room - 0.75) < 0.001, `room ${pct}, mix ${JSON.stringify(mix)}`);
    const f0 = await H(page, 'window.__onfoot.frames');
    await page.click('#pause .resume'); await frames(page, 2);
    const after = await S(), paused = await H(page, 'window.__onfoot.pos().paused');
    expect(!after.on && !paused, `after Resume: on ${after.on}, paused ${paused}`);
    await H(page, "window.__onfoot.setClock('Sat', 21)"); await H(page, "window.__onfoot.setMix('room', 0.8)");
    return `"${v1.rows[0].sub}", then "${v2.rows[0].sub}"; "${sub['Game clock']}"; "${sub.Accessibility}" then "${sub2.Accessibility}"; Room ambience ${pct} (bus ${mix.room}); Resume closed it (frames ${f0} on)`;
  });
  // (owner, 2026-12-09: "1st/3rd as one tap toggle", owner-refs/briefs/vv-loading-hud-2026-12-09.md) one button: a tap
  // anywhere on it flips the view; the lit half moves to the view it switched to and #viewTag says it for a moment
  await check('vvsettings: the 1st | 3rd switch is one tap toggle: a tap anywhere on it (either half, or its centre) flips first and third person; the lit half follows; the tag says the view it switched to; 44 px or more; V still swaps; the camera page in sync; from the top view a tap goes back to the person view you had', async () => {
    // (the standing floor in front of the big screen, room behind you for the third-person camera: at the door pose the
    // wall behind pulls it in to your head)
    await H(page, `window.__onfoot.pose('tv-east')`); await H(page, 'window.__onfoot.view("first")'); await frames(page, 2);
    const st = () => H(page, `(() => { const g = document.getElementById('viewBtn'), r0 = g.getBoundingClientRect(), t = document.getElementById('viewTag'); return { view: window.__onfoot.settings().view, lit: [...g.querySelectorAll('[data-pv]')].map((b) => b.textContent + ':' + b.dataset.on), knob: getComputedStyle(g.querySelector('.vknob')).transform, box: [r0.x, r0.y, r0.width, r0.height].map(Math.round), halves: [...g.querySelectorAll('[data-pv]')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }), tag: (t.dataset.n ?? '0') + ':' + t.textContent, seg: [...document.querySelectorAll('#segView button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.v).join(), tagName: g.tagName, label: g.getAttribute('aria-label') }; })()`);
    const a = await st(), n0 = Number(a.tag.split(':')[0]);
    const n1 = await sshot(page, 'hud-toggle-1st-393x852.png');
    await page.tap('#viewBtn [data-pv="first"]'); await frames(page, 3);   // the lit half itself: one tap still flips
    const b = await st();
    // (the third-person camera eases out behind you over about a second: the shot waits for it, then a tap brings the tag back)
    await page.waitForTimeout(2500); await frames(page, 20);
    await page.tap('#viewBtn [data-pv="third"]'); await frames(page, 2);
    const c = await st();
    await page.tap('#viewBtn'); await frames(page, 2);                     // the centre
    const c2 = await st();
    const n3 = await sshot(page, 'hud-toggle-3rd-393x852.png');
    await page.tap('#viewBtn'); await frames(page, 2);
    await page.focus('#view'); await page.keyboard.press('v'); await frames(page, 2);
    const d = await st();
    await page.keyboard.press('v'); await frames(page, 2);
    const e = await st();
    await H(page, 'window.__onfoot.view("overhead")'); await frames(page, 2);
    const f = await st();
    await page.tap('#viewBtn [data-pv="third"]'); await frames(page, 2);
    const g = await st();
    await H(page, 'window.__onfoot.view("first")');
    expect(a.view === 'first' && a.lit.join() === '1st:true,3rd:false' && a.seg === 'first' && a.tagName === 'BUTTON', 'start: ' + JSON.stringify(a));
    expect(b.view === 'third' && b.lit.join() === '1st:false,3rd:true' && b.tag === `${n0 + 1}:3rd person` && b.seg === 'third', 'a tap on the lit 1st: ' + JSON.stringify(b));
    expect(c.view === 'first' && c.lit.join() === '1st:true,3rd:false' && c.tag === `${n0 + 2}:1st person` && c.seg === 'first', 'a tap on 3rd: ' + JSON.stringify(c));
    expect(c2.view === 'third' && c2.tag === `${n0 + 3}:3rd person` && c2.knob !== a.knob, 'a tap at the centre: ' + JSON.stringify(c2));
    expect(d.view === 'third' && e.view === 'first', `V: ${d.view}, then ${e.view}`);
    expect(f.view === 'overhead' && f.lit.join() === '1st:false,3rd:false' && g.view === 'first', `top view: ${JSON.stringify(f.lit)}, then a tap: ${g.view}`);
    expect(a.box[3] >= 44 && a.halves.every((x) => x[2] >= 44 && x[3] >= 44 && inV(x)), JSON.stringify(a));
    expect(/first person/.test(a.label) && /Tap for third person/.test(a.label), a.label);
    return `${a.lit.join(' ')} -> tap 1st -> ${b.view} "${b.tag}" -> tap 3rd -> ${c.view} "${c.tag}" -> tap centre -> ${c2.view}; V: ${d.view}, ${e.view}; top view lit ${f.lit.join(' ')}, a tap -> ${g.view}; camera page "${b.seg}" with the switch; button ${a.box[2]}x${a.box[3]}, halves ${a.halves.map((x) => `${x[2]}x${x[3]}`).join(', ')}; "${a.label}"; ${path.basename(n1)}, ${path.basename(n3)}`;
  });
  await check('vvsettings: no console errors after the settings and the switch', async () => { expect(!errors.length, errors.join(' | ')); });
  await ctx.close().catch(() => {});
  // a phone held sideways: the sheet centred, its rows in two columns, Resume in view
  const L2 = await open([852, 393], 'quality=low&day=Sat&hour=21&hint=0', true);
  await check('vvsettings: landscape 852 x 393: the settings sheet fits (rows and Resume on screen, 44 px or more); the Sound page\'s sliders and Resume fit too', async () => {
    const vp2 = L2.page.viewportSize(), inV2 = (b) => b[0] >= 0 && b[1] >= 0 && b[0] + b[2] <= vp2.width + 0.5 && b[1] + b[3] <= vp2.height + 0.5;
    await H(L2.page, `window.__onfoot.pose('door')`); await frames(L2.page, 2);
    await L2.page.click('#menu'); await frames(L2.page, 1);
    const s = await H(L2.page, 'window.__onfoot.settings()');
    expect(s.on && s.rows.every((r) => r.box[3] >= 44 && inV2(r.box)) && inV2(s.resume) && s.resume[3] >= 44, JSON.stringify(s));
    const n = await sshot(L2.page, 'settings-main-852x393.png');
    await L2.page.click('#pause [data-open="sound"]'); await frames(L2.page, 1);
    const snd = await H(L2.page, `[...document.querySelectorAll('#sp-sound input[type=range]')].map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; })`);
    const s2 = await H(L2.page, 'window.__onfoot.settings()');
    const n2 = await sshot(L2.page, 'settings-sound-852x393.png');
    expect(snd.every((b) => inV2(b) && b[3] >= 44) && inV2(s2.resume), JSON.stringify({ snd, resume: s2.resume }));
    expect(!L2.errors.length, L2.errors.join(' | '));
    return `rows ${s.rows.map((r) => `${r.box[2]}x${r.box[3]}@${r.box[0]},${r.box[1]}`).join(' ')}; Resume ${s.resume.join(',')}; sliders all on screen; ${path.basename(n)}, ${path.basename(n2)}`;
  });
  await L2.ctx.close().catch(() => {});
}

// ------------------------------------------------------------------------------------------------ the steady crowd
// (owner, 2026-12-08 ~8 PM PT) no crowd simulation by the hour: the bar is always busy, never packed, about 60 guests
// while open (steady.ts: crowdTarget(players) = max(15, 60 − players), the rule for later live servers; roadmap only)
if (want('steady')) {
  console.log('the steady crowd (Low, 640 x 360): 30 sim minutes at several times of day');
  const { ctx, page, errors } = await open([640, 360], 'quality=low&day=Sat&hour=21&hint=0');
  await check('steady: boots with no console errors', async () => { expect(!errors.length, errors.join(' | ')); });
  await check('steady: crowdTarget(players) = max(15, 60 − players): 0 → 60, 1 → 59, 10 → 50, 45 → 15, 100 → 15', async () => {
    const r = await H(page, '[0, 1, 10, 45, 100].map((n) => window.__onfoot.crowdTarget(n))');
    expect(r.join() === '60,59,50,15,15', r.join());
    return r.join(', ');
  });
  const times = [['Sat', 21], ['Tue', 15], ['Sun', 10], ['Fri', 23.5], ['Wed', 12]];
  const rows = [];
  await check('steady: open at Sat 21:00, Tue 15:00, Sun 10:00, Fri 23:30 and Wed 12:00, the guests (live + held + fillers) stay within 60 ± 8 every 5 sim minutes over 30; the target 60 at every hour; people still come and go', async () => {
    for (const [d, h] of times) {
      const c = await H(page, `window.__onfoot.setClock('${d}', ${h})`);
      const keys0 = new Set((await H(page, 'window.__onfoot.npcs()')).map((n) => n.key));
      const samples = [];
      for (let k = 0; k <= 6; k++) {
        if (k) await H(page, 'window.__onfoot.fastForward(5)');
        const f = await H(page, 'window.__onfoot.fillerCheck()');
        samples.push({ t: k * 5, target: f.target, guests: f.live + f.held + f.fillers, live: f.live, held: f.held, fillers: f.fillers, staff: f.staff });
      }
      const keys1 = new Set((await H(page, 'window.__onfoot.npcs()')).map((n) => n.key));
      const left = [...keys0].filter((k) => !keys1.has(k)).length, came = [...keys1].filter((k) => !keys0.has(k)).length;
      rows.push({ at: `${d} ${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`, open: c.open, level: c.level, samples, left, came });
    }
    summary.steady = rows;
    for (const r of rows) {
      expect(r.open && r.level === 'Open', `${r.at}: ${r.open} ${r.level}`);
      for (const s of r.samples) expect(s.target === 60 && s.guests >= 52 && s.guests <= 68, `${r.at} +${s.t} min: ${JSON.stringify(s)}`);
    }
    expect(rows.some((r) => r.left > 0 && r.came > 0), 'nobody came or went: ' + rows.map((r) => `${r.at} left ${r.left} came ${r.came}`).join('; '));
    return rows.map((r) => `${r.at}: ${r.samples.map((s) => s.guests).join(' ')} (live ${Math.min(...r.samples.map((s) => s.live))}-${Math.max(...r.samples.map((s) => s.live))}, staff ${r.samples[0].staff}); ${r.left} live guests left, ${r.came} came`).join('; ');
  });
  await check('steady: closed (Tue 09:30) still closed: nobody inside, the row says "Simulated people · Closed"; no crowd level label ("· Quiet", "· Easy", "· Lively", "· Packed", "Simulated crowd") and no "crowd level" anywhere in the page\'s text', async () => {
    const c = await H(page, "window.__onfoot.setClock('Tue', 9.5)");
    await H(page, 'window.__onfoot.fastForward(1)');
    const f = await H(page, 'window.__onfoot.fillerCheck()'), inside = (await H(page, 'window.__onfoot.npcs()')).filter((x) => x.mode === 'live' && x.indoor).length;
    const txt = await H(page, `document.getElementById('crowdText').textContent`), body = await H(page, 'document.body.textContent');
    await H(page, "window.__onfoot.setClock('Sat', 21)");
    const open = await H(page, `document.getElementById('crowdText').textContent`);
    expect(!c.open && c.level === 'Closed' && f.target === 0 && f.live === 0 && f.fillers === 0 && inside === 0, JSON.stringify({ c, f, inside }));
    expect(txt === 'Simulated people · Closed' && open === 'Simulated people', `${txt} / ${open}`);
    // (a level label as the old row wrote it, "Simulated crowd · Lively"; the about sheet's own "never packed" is fine)
    const bad = body.match(/Simulated crowd|·\s*(Quiet|Easy|Lively|Packed)\b|crowd level/i);
    expect(!bad, 'a crowd level in the page: ' + (bad ? body.slice(Math.max(0, bad.index - 40), bad.index + 40) : ''));
    return `closed: target ${f.target}, live ${f.live}, fillers ${f.fillers}, inside ${inside}; "${txt}", open "${open}"; no level words`;
  });
  await ctx.close().catch(() => {});
}

// ------------------------------------------------------------------------------------------------ Lot 57 unaffected
if (want('lot57')) {
  await check('lot57: Lot 57\'s page still builds with its own config', async () => {
    const out = execFileSync('npx', ['vite', 'build', '--config', 'src/onfoot/vite.config.ts'], { cwd: ROOT, encoding: 'utf8', timeout: 900000 });
    const m = /dist\/onfoot\/index\.html\s+([\d,.]+ kB)/.exec(out);
    return `dist/onfoot/index.html ${m ? m[1] : '(built)'}`;
  });
}
await closeAll();
const pass = results.filter((r) => r.ok).length;
console.log(`\n${pass} of ${results.length} pass`);
save();
if (pass !== results.length) process.exitCode = 1;
