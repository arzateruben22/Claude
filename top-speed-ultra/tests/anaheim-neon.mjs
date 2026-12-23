// node tests/anaheim-neon.mjs [dist/top-speed-ultra.html] [--node]
// Futuristic Anaheim (owner, 2026-12-16 ~3:17 PM PT: "Yes like incorporate futuristic cyberpunk looking buildings and
// signs throughout Anaheim"; owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md).
// Part 1, no browser: every sign name is invented, readable, PG and ours (a deny-list of real brands, the pending
// sponsors, theme-park marks and adult, alcohol, vape, casino and drug words), Latin letters only; every cell sits on
// the one 1024 atlas without overlapping another; the whole district is built tile by tile and its signs, streaks,
// tubes and crowns counted (enough distinct names placed, every format and animation used, the street gates' clear
// height, the streak cap per window, nothing glowing on Vega & Vinnie's or the Diamond lot's own buildings).
// Part 2, in the built game (one browser, two contexts one after the other): Ultra and Retro Low at one street spot;
// day (signs plain paint, no streaks, no streak draw), sunset (the neon about 60 %), night (full; streaks on and
// visibly colouring the road: the frame with and without them differs there), rain by night (the wet look is the
// larger of night and rain, never the sum), rain by day (wet, no streaks), one sign mesh and one streak mesh in the
// scene, a governor step-down drops the extras, reduced motion stops the flicker, Retro flags its flat look.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const result = await build({
  stdin: { contents: `export {District} from './src/game/anaheim/District';
    export {tile, streetMaterial} from './src/game/anaheim/StreetMesh';
    export {TILE, key} from './src/game/anaheim/StreetGraph';
    export {BAR_RING} from './src/game/anaheim/VenueLots';
    export {CLAUDINA} from './src/game/anaheim/Claudina';
    export {ORIGIN as LOT57, PLAN as LOT57_PLAN, inVenue} from './src/onfoot/lot57/coords';
    export * from './src/game/anaheim/Neon';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' },
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const N = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
const { District, tile, streetMaterial, TILE, key, BAR_RING, CLAUDINA, LOT57, LOT57_PLAN, inVenue, FASCIA, BLADES, BOARDS, NAMES2, CELLS, SIGN_TEXTS, cellRect, artOf, FASCIA0, BLADE0, BOARD0, NAMES20, ATLAS_W, ATLAS_H, STREAK_CAP } = N;

// ------------------------------------------------------------------------------------------------ the names
// Real brands, chains, products, people and places' businesses the signs must never name (whole words, any case).
const REAL = [
  'disney', 'disneyland', 'pixar', 'marvel', 'lucasfilm', 'star wars', 'mickey', 'minnie', 'goofy', 'donald duck', 'epcot',
  'knott', 'universal', 'six flags', 'angels', 'ducks', 'honda center', 'angel stadium', 'anaheim',
  'starbucks', "mcdonald", 'mcdonalds', 'in-n-out', 'taco bell', 'chipotle', 'subway', 'wendy', 'burger king', 'kfc',
  'denny', 'dennys', 'ihop', 'del taco', 'jack in the box', 'carl', 'panda express', 'boba guys', 'coca-cola', 'coca cola',
  'coke', 'pepsi', 'red bull', 'monster', 'apple', 'iphone', 'samsung', 'sony', 'playstation', 'nintendo', 'sega', 'atari',
  'xbox', 'microsoft', 'google', 'amazon', 'netflix', 'youtube', 'instagram', 'tiktok', 'facebook', 'uber', 'lyft',
  'toyota', 'honda', 'ford', 'nissan', 'bmw', 'mercedes', 'tesla', 'ferrari', 'lamborghini', 'porsche', 'chevrolet', 'chevy',
  'shell', 'chevron', 'arco', 'mobil', 'exxon', 'texaco', 'walmart', 'target', 'costco', 'best buy', '7-eleven', 'cvs',
  'walgreens', 'rite aid', 'autozone', "o'reilly", 'pep boys', 'hilton', 'marriott', 'hyatt', 'sheraton', 'holiday inn',
  'motel 6', 'best western', 'radisson', 'wyndham', 'nike', 'adidas', 'rolex', 'hot wheels', 'mattel', 'lego',
  'cyberpunk', 'night city', 'arasaka', 'militech', 'kiroshi', 'blade runner', 'tyrell', 'akira', 'ghost in the shell',
  'astra', 'stics', 'mirai',
  // a famous singer's stage name: a karaoke sign would read as hers
  'lucero',
  // the sponsors whose OK is pending (DECISIONS.md, 2026-12-15): not on our neon until they say yes
  'lumevina', 'luemvina', 'steveeeyyy', 'twitch', 'bite club',
];
// Not PG for a 13+ game, or not for a street sign of ours.
const ADULT = ['beer', 'wine', 'liquor', 'brew', 'brewery', 'pub', 'tavern', 'saloon', 'cocktail', 'cocktails', 'tequila',
  'mezcal', 'vodka', 'whiskey', 'cerveza', 'cantina', 'vape', 'vapes', 'smoke', 'smoke shop', 'tobacco', 'cigar', 'hookah',
  'cbd', 'cannabis', 'weed', 'dispensary', '420', 'casino', 'poker', 'bet', 'bets', 'lotto', 'slots', 'adult', 'xxx',
  'strip', 'nude', 'sexy', 'gun', 'guns', 'ammo', 'pawn',
  // numbers that are hate symbols (ADL's list)
  '88', '14', '1488', '18', '311'];
const OURS = ['OC ULTRA', 'ROSSINI', 'TEMPESTA', 'FOLATA'];
// Not the Vela E (nor its brand) while the owner hasn't decided whether it is visible (DECISIONS.md, Open)
const HELD = ['vela', 'vela e'];
// The plain sub-signs and service words: not business names
const GENERIC = ['PARKING', 'OPEN 24 HOURS', 'ABIERTO', 'OPEN LATE', 'GAME NIGHT'];
const words = (t) => ' ' + t.toLowerCase().replace(/[^a-z0-9áéíóúñü'&-]+/g, ' ') + ' ';
const texts = [...new Set(CELLS.flatMap((c) => [c.text, c.sub].filter(Boolean)))];
for (const t of texts) {
  const w = words(t);
  for (const bad of [...REAL, ...ADULT, ...HELD]) assert(!w.includes(' ' + bad + ' '), `"${t}" names "${bad}"`);
  // readable Latin letters, digits and plain punctuation only: no imitation or gibberish scripts
  assert(/^[A-Z0-9ÁÉÍÓÚÑÜ &·'.!-]+$/.test(t.trim()), `"${t}" has letters outside plain Latin capitals`);
}
const businesses = new Set([...FASCIA, ...NAMES2].map((c) => c.text.split('  ·  ')[0].trim()).filter((t) => !OURS.some((o) => t.startsWith(o)) && !GENERIC.includes(t)));
// (neon pass 2 added twelve names in a second block of cells)
assert(businesses.size >= 30 && businesses.size <= 50, `about 35 invented names: ${businesses.size}`);
for (const o of OURS) assert(texts.some((t) => t.includes(o)), `the game's own ${o} on a sign`);
assert.equal(SIGN_TEXTS.length, new Set(SIGN_TEXTS).size);

// ------------------------------------------------------------------------------------------------ the atlas
const rects = CELLS.map((_, i) => {
  const id = i < FASCIA.length ? FASCIA0 + i : i < FASCIA.length + BLADES.length ? BLADE0 + i - FASCIA.length
    : i < FASCIA.length + BLADES.length + BOARDS.length ? BOARD0 + i - FASCIA.length - BLADES.length : NAMES20 + i - FASCIA.length - BLADES.length - BOARDS.length;
  return [id, cellRect(id)];
});
for (const [id, [x, y, w, h]] of rects) {
  // (neon pass 2: the atlas is a distance field, 1024 x 1280 layout units: a fourth block of names under the boards)
  assert(x >= 0 && y >= 0 && x + w <= ATLAS_W && y + h <= ATLAS_H, `cell ${id} off the atlas`);
  assert.equal(artOf(id), CELLS[rects.findIndex((r) => r[0] === id)]);
  for (const [other, [x2, y2, w2, h2]] of rects) if (other !== id) assert(x + w <= x2 || x2 + w2 <= x || y + h <= y2 || y2 + h2 <= y, `cells ${id} and ${other} overlap`);
}
assert(FASCIA.length <= 32 && BLADES.length <= 16 && BOARDS.length <= 8 && NAMES2.length <= 16, 'the atlas rows hold 32 fascias, 16 blades, 8 boards, 16 more names');

// ------------------------------------------------------------------------------------------------ the district
const city = new District(), g = city.graph, mat = streetMaterial({ value: 0 }, { value: false });
// the buildings of Vega & Vinnie's (the cantina) and the Diamond lot (the Lot 57 compound and its car park) keep their
// own look: no neighbour's neon on them
const lotBox = (() => { const l = LOT57_PLAN.lot; return [LOT57.x + l.x0, LOT57.z + l.z0, LOT57.x + l.x1, LOT57.z + l.z1]; })();
const keep = { cantina: { ring: BAR_RING }, lot57: { compound: true }, 'lot57 car park': lotBox };
// (Vega & Vinnie's: its U-shaped building's outline and 1 m round it; the street lamps on the public roads past its
// car park may carry neon. The Lot 57 compound: 2 m in from its edges, as the neighbours' walls on the fence line may glow.)
const inRing = (ring, x, z) => {
  let odd = false, near = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) odd = !odd;
    const dx = xj - xi, dz = zj - zi, t = Math.max(0, Math.min(1, ((x - xi) * dx + (z - zi) * dz) / (dx * dx + dz * dz || 1)));
    near = Math.min(near, Math.hypot(x - xi - t * dx, z - zi - t * dz));
  }
  return odd || near < 1;
};
const inside = (box, x, z, pad = -2) => box.ring ? inRing(box.ring, x, z)
  : box.compound ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([u, v]) => inVenue(x - LOT57.x + 2 * u, z - LOT57.z + 2 * v))
  : x > box[0] - pad && x < box[2] + pad && z > box[1] - pad && z < box[3] + pad;
const placed = new Map(), kinds = { fascia: 0, blade: 0, board: 0, holo: 0 }, anims = new Set();
let signs = 0, glints = 0, tiles = 0, tubes = 0, crowns = 0, curtain = 0, gates = 0, gateBoards = 0, gatePosts = 0, cyberBays = 0,
  dryCorners = 0, wetCorners = 0, brandBoards = 0, worstPost = Infinity, pylonBrand = 0, perTileMax = 0;
const brand = (art) => art.kind === 'board' && !art.holo;
// the venues' own ground (Vega & Vinnie's court, patio and car park; the Diamond lot's car park and yard): every
// ground-level corner the venue itself draws stays dry (Batch.venue's tag), and no streak lies on it
const venueGlints = [], dryTris = [];
for (const id of g.cells.keys()) {
  const j = Math.round(id / 1000), i = id - 1000 * j;
  const mesh = tile(g, i * TILE, j * TILE, mat, [], false, []);
  tiles++;
  const { neon, glints: gl } = mesh.userData;
  signs += neon.length; glints += gl.length; perTileMax = Math.max(perTileMax, gl.length);
  for (const s of neon) {
    assert(s.cell >= 0 && s.cell < NAMES20 + NAMES2.length && artOf(s.cell), `sign cell ${s.cell}`);
    assert([s.x, s.y, s.z, s.h, s.w, s.t].every(Number.isFinite) && s.w > 0.3 && s.t > 0.3 && s.w < 16, 'sign size');
    const art = artOf(s.cell);
    placed.set(art.text, (placed.get(art.text) ?? 0) + 1);
    kinds[art.holo ? 'holo' : art.kind]++;
    if (art.anim) anims.add(art.anim);
    for (const [name, box] of Object.entries(keep)) assert(!inside(box, s.x, s.z), `a neon sign on ${name}'s own building at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
    // a board high over the lanes (a street gate's, a rooftop frame's): 7.4 m clear under it at least
    if (s.two && s.y > 8.5 && s.w > 6) { gateBoards++; assert(s.y - s.t / 2 >= 7.4, 'gate clearance'); }
    if (brand(art)) brandBoards++;
    // a pylon's sub-sign (low, two-faced, 3.4 m wide) is the business's own or a plain strip, never one of our ads
    if (s.two && s.w === 3.4 && brand(art)) pylonBrand++;
  }
  // the street gates: every post (no collision) stands clear of every link's paved width, the turnarounds included
  for (const gate of mesh.userData.gates) {
    gates++;
    for (const p of gate) {
      gatePosts++;
      for (const r of g.near(p.x, p.z)) {
        const gap = r.gap(p.x, p.z);
        worstPost = Math.min(worstPost, gap);
        assert(gap > 0.5, `a gate post ${gap.toFixed(2)} m from ${r.label || 'an unnamed link'} ${r.id} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      }
      assert(!g.onReturn(p.x, p.z, 0.5), `a gate post on a turnaround at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    }
  }
  for (const s of gl) if (Math.hypot(s.x - LOT57.x, s.z - LOT57.z) < 250 || Math.hypot(s.x - BAR_RING[0][0], s.z - BAR_RING[0][1]) < 250) venueGlints.push(s);
  for (const s of gl) assert([s.x, s.z, s.width, s.reach].every(Number.isFinite) && s.width > 0 && s.reach > 0 && s.reach <= 30, 'streak');
  const paving = mesh.geometry.attributes.paving, pos = mesh.geometry.attributes.position;
  const venueTile = id === CLAUDINA || id === key(LOT57.x - 41, LOT57.z - 38);
  // (dry: a venue's own corner (0, -1), or a venue aisle's lane coordinate + 16 (x 1024))
  const dry = (v) => (paving.getX(v) === 0 && paving.getY(v) === -1) || (paving.getX(v) >= 8 && paving.getY(v) >= 12 * 1024);
  if (venueTile) {
    const index = mesh.geometry.index;
    for (let t = 0; t < index.count; t += 3) {
      const [a, b2, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
      if ([a, b2, c].every((v) => dry(v) && pos.getY(v) < 0.06)) dryTris.push([a, b2, c].map((v) => [pos.getX(v), pos.getZ(v)]));
    }
  }
  for (let v = 0; v < paving.count; v++) {
    const code = paving.getX(v), x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    if (venueTile && y > -0.07 && y < 0.06) { if (dry(v)) dryCorners++; else if (inside(lotBox, x, z, 0)) wetCorners++; }
    if (code < 1 || code > 7) continue;
    if (code <= 2) tubes++; else if (code <= 5) crowns++; else if (code === 6) curtain++; else cyberBays++;
    // neon (1-5) and the cyber glazing (7: the cool office light and the sky in the glass) stay off the venues
    if (code <= 5 || code === 7) for (const [name, box] of Object.entries(keep)) assert(!inside(box, x, z), `${code === 7 ? 'cyber glazing' : 'neon'} on ${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  mesh.geometry.dispose();
}
const names = [...placed.keys()].filter((t) => FASCIA.some((c) => c.text === t));
assert(names.length >= 20, `distinct shop names placed: ${names.length}`);
assert(Object.values(kinds).every((n) => n > 20), `every format placed: ${JSON.stringify(kinds)}`);
assert(anims.has(1) && anims.has(2) && anims.has(3), 'a flicker, a blinking arrow and a scrolling strip placed');
assert(gates >= 20, `street gates on the main corridors: ${gates}`);
assert(tubes > 10000 && crowns > 500 && curtain > 1000 && cyberBays > 10000, `tubes ${tubes}, crowns ${crowns}, curtain glass ${curtain}, cyber window corners ${cyberBays}`);
assert(dryCorners > 200, `the venues' own ground stays dry: ${dryCorners} corners`);
// no streak's foot on a venue's own (dry) ground: its lamps cast none, and the neighbours' fall outside it
const inTri = ([[ax, az], [bx, bz], [cx, cz]], x, z) => {
  const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};
for (const s of venueGlints) assert(!dryTris.some((t) => inTri(t, s.x, s.z)), `a streak on a venue's own ground at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
assert(pylonBrand === 0, `pylons carry our brand ads: ${pylonBrand}`);
// the game's own brand boards: a few big billboards on the tallest walls (street gates carry fascia cells)
assert(brandBoards < 150, `own-brand billboards: ${brandBoards}`);
// The window's streaks share one mesh capped at 1024 quads: the busiest 5 x 5 window at the four spots stays under it.
let windowMax = 0;
for (const [x, z] of [[-7716, -12917], [-7891, -9390], [-5480, -8980], [-7418, -12851]]) {
  city.stream(x, z, 25);
  // (neon pass 2: the pools under the signs share the mesh and are what is left out over the cap; the streaks must fit)
  windowMax = Math.max(windowMax, [...city.glints.values()].reduce((n, l) => n + l.filter((g) => !g.pool).length, 0));
}
assert(windowMax <= STREAK_CAP && STREAK_CAP === 1024, `streaks in the busiest window ${windowMax}`);
city.dispose();
console.log('PASS names and district', { names: businesses.size, texts: texts.length, tiles, signs, glints, perTileMax, windowMax, kinds, gates, gatePosts,
  worstPostGap: +worstPost.toFixed(2), gateBoards, brandBoards, tubes, crowns, curtain, cyberBays, dryCorners, wetCorners, dryTris: dryTris.length, venueGlints: venueGlints.length });

// ------------------------------------------------------------------------------------------------ the built game
const game = process.argv.slice(2).find((a) => a.endsWith('.html')) ?? 'dist/top-speed-ultra.html';
if (process.argv.includes('--node') || !existsSync(game)) {
  console.log(process.argv.includes('--node') ? 'skipped the browser part (--node)' : `skipped the browser part: no ${game}`);
  process.exit(0);
}
const { launch, close } = await import('../control/gfx/freeway-pass4/scripts/lib.mjs');
const GRAPHICS = { ultra: { quality: 'ultra', style: 'standard', look: 'hd' }, retro: { quality: 'low', style: 'retro', look: 'ultra' } };
const SPOT = { x: -7418, z: -12851, h: 0.27 };      // South Olive St off Lincoln: shops, signs and lamps both sides
const browser = await launch();
const report = {};
try {
  for (const g of ['ultra', 'retro']) {
    // (Retro also runs with the OS's reduced motion: the flicker, the blink and the scroll stop)
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, reducedMotion: g === 'retro' ? 'reduce' : 'no-preference' });
    await ctx.addInitScript((s) => {
      localStorage.setItem('tsu.settings', JSON.stringify(s));
      localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-16', rounds: [] }));
    }, { ...GRAPHICS[g], v: 6, qualityChosen: true, adaptive: false, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'day', weather: 'clear', handling: 0.35 });
    const page = await ctx.newPage(), errors = [];
    page.setDefaultTimeout(1200000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(pathToFileURL(path.resolve(game)).href);
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 });
    await page.addStyleTag({ content: '.toasts{display:none!important} .overlay:has(.panel.paused){display:none!important}' });
    await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: 'Start run', exact: true }).click();
    await page.waitForFunction(() => window.__game.inAnaheim && !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 1200000, polling: 500 });
    const frames = async (n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 1200000, polling: 250 }); };
    const at = async (time, weather) => {
      await page.evaluate(({ spot, time, weather }) => {
        const g = window.__game;
        g.setPaused(true);
        if (g.settings.time !== time || g.settings.weather !== weather) window.__updateSettings({ time, weather });
        g.env.set(time, weather, true); g.env.flushEnv();
        const q = g.city.graph.locate(spot.x, spot.z, spot.h);
        g.traffic.cars.length = 0;
        g.placeCar(q.path, Math.max(2, q.s), q.path.laneOf(q.d), 0);
        g.stream(25); g.setCam('chase');
        g.setPaused(false); g.fastForward(1, {}, 0); g.setPaused(true); g.stream(25);
      }, { spot: SPOT, time, weather });
      await frames(4);
      await page.evaluate(({ time, weather }) => { const g = window.__game; g.env.set(time, weather, true); g.env.flushEnv(); }, { time, weather });
      await frames(4);
      return page.evaluate(() => {
        const g = window.__game, c = g.city, n = c.neon, l = c.look;
        let signMeshes = 0, streakMeshes = 0;
        g.scene.traverse((o) => { if (o.name === 'anaheim-neon-signs') signMeshes++; if (o.name === 'anaheim-wet-streaks') streakMeshes++; });
        const mats = new Set(); c.group.traverse((o) => { if (o.isMesh) mats.add(o.material.uuid ?? o.material); });
        return { dusk: l.dusk.value, wet: l.wet.value, envWet: g.env.wet, streak: n.streak.value, streaksDrawn: n.glints.visible, signs: n.count, signsDrawn: n.mesh.visible,
          glints: n.glintCount, motion: l.motion.value, extras: l.extras.value, retro: l.retro.value, flat: n.flat.value,
          atlas: n.atlas.image.width + 'x' + n.atlas.image.height, signMeshes, streakMeshes, materials: mats.size };
      });
    };
    // the mean colour difference over the road ahead (the lower half of the frame) with the streaks on and off. The
    // signs' scroll and the sky keep moving while the game is paused, so the "on" shot sits between two "off" shots and
    // only the pixels that stayed put across them count.
    const roadDiff = async () => {
      const shot = async () => (await page.screenshot({ type: 'png', clip: { x: 0, y: 232, width: 960, height: 248 } }));
      // (the game sets the streak mesh's visibility every frame, so the test hides its material instead)
      const streaks = async (on) => { await page.evaluate((on) => { window.__game.city.neon.glints.material.visible = on; }, on); await frames(3); };
      // (neon pass 3) the sidewalk people (Kit) and the crosswalk walkers (Crosswalks) move between the three pictures
      // when frames are slow: they are hidden for them so that only the streaks differ (a walker passing through the
      // band between the first and third picture read as a "lit" block; probe 2026-12-21: two blocks at a walker's head)
      const people = (on) => page.evaluate((on) => { const c = window.__game.city; for (const m of [c.kit?.meshes[2], c.walkers?.mesh]) if (m) m.visible = on; }, on);
      // (neon pass 5) and so does the light: an LED board's picture changes between the first and the third shot (it stopped
      // the day check now and then, 1 or 2 blocks of 3,720): the lights' clock is held for the three; the limits are the same
      const hold = (on) => page.evaluate((on) => { const c = window.__game.city.look.clock; if (on) { const t = c.value; Object.defineProperty(c, 'value', { configurable: true, enumerable: true, get: () => t, set: () => {} }); }
        else { const t = c.value; Object.defineProperty(c, 'value', { configurable: true, enumerable: true, writable: true, value: t }); } }, on);
      await people(false); await hold(true);
      await streaks(false); const off = await shot();
      await streaks(true); const on = await shot();
      await streaks(false); const off2 = await shot();
      await streaks(true); await people(true); await hold(false);
      return page.evaluate(async ([a, b, c]) => {
        // (8 x 8 blocks: Ultra's film grain changes every pixel a little every frame; a streak shifts a whole block)
        const img = async (u8) => {
          const bmp = await createImageBitmap(new Blob([new Uint8Array(u8)], { type: 'image/png' })), cv = new OffscreenCanvas(bmp.width, bmp.height), x = cv.getContext('2d');
          x.drawImage(bmp, 0, 0);
          const p = x.getImageData(0, 0, bmp.width, bmp.height).data, W = bmp.width >> 3, H = bmp.height >> 3, out = new Float32Array(W * H * 3);
          for (let y = 0; y < H * 8; y++) for (let x2 = 0; x2 < W * 8; x2++) for (let k = 0; k < 3; k++) out[((y >> 3) * W + (x2 >> 3)) * 3 + k] += p[(y * bmp.width + x2) * 4 + k] / 64;
          return out;
        };
        const A = await img(a), B = await img(b), C = await img(c);
        const d = (P, Q, i) => Math.abs(P[i] - Q[i]) + Math.abs(P[i + 1] - Q[i + 1]) + Math.abs(P[i + 2] - Q[i + 2]);
        let sum = 0, lit = 0, n = 0, moving = 0;
        for (let i = 0; i < A.length; i += 3) {
          if (d(A, C, i) > 6) { moving++; continue; }
          const k = d(A, B, i); n++; sum += k; if (k > 20) lit++;
        }
        return { mean: sum / Math.max(1, n), lit, moving, blocks: A.length / 3 };
      }, [[...off], [...on], [...off2]]);
    };
    // The road's luminance (Rec. 709 on the sRGB bytes, 0-255) in two boxes of the frame: just ahead of the car (its
    // headlight pool) and the near road beside it. The streaks are hidden for this, so only the asphalt is measured.
    const BOXES = { pool: { x: 400, y: 226, width: 160, height: 44 }, near: { x: 150, y: 300, width: 200, height: 90 } };
    const luma = async () => {
      await page.evaluate(() => { window.__game.city.neon.glints.material.visible = false; });
      await frames(3);
      const out = {};
      for (const [k, clip] of Object.entries(BOXES)) {
        const png = await page.screenshot({ type: 'png', clip });
        out[k] = await page.evaluate(async (u8) => {
          const bmp = await createImageBitmap(new Blob([new Uint8Array(u8)], { type: 'image/png' })), cv = new OffscreenCanvas(bmp.width, bmp.height), x = cv.getContext('2d');
          x.drawImage(bmp, 0, 0);
          const p = x.getImageData(0, 0, bmp.width, bmp.height).data;
          let sum = 0; for (let i = 0; i < p.length; i += 4) sum += 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2];
          return sum / (p.length / 4);
        }, [...png]);
      }
      await page.evaluate(() => { window.__game.city.neon.glints.material.visible = true; });
      return out;
    };
    // the same frame with the wet look held at 0 (the game sets it every frame, so the test pins the uniform)
    const dryLuma = async () => {
      await page.evaluate(() => { Object.defineProperty(window.__game.city.look.wet, 'value', { get: () => 0, set: () => {}, configurable: true }); });
      const out = await luma();
      await page.evaluate(() => { const w = window.__game.city.look.wet; delete w.value; w.value = 0; });
      await frames(3);
      return out;
    };
    const r = report[g] = {};
    r.day = await at('day', 'clear');
    assert(r.day.dusk < 0.02 && r.day.streak === 0 && !r.day.streaksDrawn && r.day.wet === 0, `${g} day: plain paint, dry, no streaks ${JSON.stringify(r.day)}`);
    assert(r.day.signs > 100 && r.day.signsDrawn && (r.day.atlas === '2048x2560' || r.day.atlas === '1024x1280'), `${g} day: the signs on the one atlas ${JSON.stringify(r.day)}`);
    assert(r.day.signMeshes === 1 && r.day.streakMeshes === 1, `${g}: one sign mesh and one streak mesh ${JSON.stringify(r.day)}`);
    r.dayDiff = await roadDiff();
    assert(r.dayDiff.mean < 1.5 && r.dayDiff.lit === 0, `${g} day: no streaks on the road ${JSON.stringify(r.dayDiff)}`);
    r.sunset = await at('sunset', 'clear');
    assert(r.sunset.dusk > 0.4 && r.sunset.dusk < 0.8 && r.sunset.streak > 0.1 && r.sunset.streak < r.sunset.dusk, `${g} sunset: the neon comes on ${JSON.stringify(r.sunset)}`);
    r.night = await at('night', 'clear');
    // (Ultra's painted streaks: 0.55 of the wet look until neon pass 4, 0.22 since: the mirror carries the signs' light now, and
    // the streaks are the smear under it. What they do to the road on screen is measured below, unchanged)
    assert(r.night.dusk > 0.98 && Math.abs(r.night.wet - 0.85) < 0.02 && Math.abs(r.night.streak - (g === 'retro' ? 0.85 : 0.85 * 0.22)) < 0.02 && r.night.streaksDrawn, `${g} night: freshly wet, streaks on ${JSON.stringify(r.night)}`);
    r.nightDiff = await roadDiff();
    assert(r.nightDiff.mean > 2 && r.nightDiff.lit > 40, `${g} night: the streaks colour the road ${JSON.stringify(r.nightDiff)}`);
    // the wet night keeps the road where the driver looks: the headlight pool and the near road at least 85 % of the
    // same frame with the wet look held at 0 (the darkening and the sheen are toward the horizon)
    r.wetLuma = await luma(); r.dryLuma = await dryLuma();
    r.poolRatio = +(r.wetLuma.pool / r.dryLuma.pool).toFixed(3); r.nearRatio = +(r.wetLuma.near / r.dryLuma.near).toFixed(3);
    assert(r.poolRatio >= 0.85 && r.nearRatio >= 0.85, `${g} night: the headlight pool and the near road stay bright on the wet street ${JSON.stringify({ wet: r.wetLuma, dry: r.dryLuma })}`);
    r.rainNight = await at('night', 'rain');
    assert(r.rainNight.envWet > 0.5 && Math.abs(r.rainNight.wet - Math.max(0.85, r.rainNight.envWet)) < 1e-6 && r.rainNight.streak <= 1.0001,
      `${g} rain by night: the larger of the two, never the sum ${JSON.stringify(r.rainNight)}`);
    // and on screen: rain on the wet night doesn't double up. The streaks colour the road about as much as on a dry
    // night (their strength is dusk x wet, wet capped at 1), and the road's own brightness stays near the dry night's
    r.rainDiff = await roadDiff();
    r.rainLuma = await luma();
    assert(r.rainDiff.mean < r.nightDiff.mean * 1.5 + 1, `${g} rain by night: the streaks no stronger than a dry night's x 1.5 ${JSON.stringify({ rain: r.rainDiff, night: r.nightDiff })}`);
    assert(r.rainLuma.pool < r.wetLuma.pool * 1.35 + 2 && r.rainLuma.near < r.wetLuma.near * 1.35 + 2, `${g} rain by night: the road no brighter than a dry wet night's x 1.35 ${JSON.stringify({ rain: r.rainLuma, night: r.wetLuma })}`);
    r.rainDay = await at('day', 'rain');
    assert(r.rainDay.wet > 0.5 && r.rainDay.streak === 0 && !r.rainDay.streaksDrawn, `${g} rain by day: wet, no streaks ${JSON.stringify(r.rainDay)}`);
    if (g === 'ultra') {
      assert(r.night.motion === 1 && r.night.extras === true && r.night.retro === 0 && r.night.flat === 0, `ultra: motion, extras, not retro ${JSON.stringify(r.night)}`);
      // the frame governor steps down: crowns, beacons, streaks and flicker go first
      await at('night', 'clear');
      const down = await page.evaluate(async () => {
        const g = window.__game, saved = g.gov.level;
        g.gov.level = 1;
        const f0 = g.frames; while (g.frames < f0 + 3) await new Promise((r) => setTimeout(r, 100));
        const l = g.city.look, out = { extras: l.extras.value, motion: l.motion.value, streaksDrawn: g.city.neon.glints.visible };
        g.gov.level = saved;
        return out;
      });
      r.governor = down;
      assert(down.extras === false && down.motion === 0 && down.streaksDrawn === false, `governor step-down drops the extras ${JSON.stringify(down)}`);
      // the approach preview's cut (RampView.cut puts a clipping plane on the district's visible materials): the signs
      // and the streaks take the tiles' planes before each draw, even if they were hidden when the cut was made
      await at('night', 'clear');
      const cut = await page.evaluate(async () => {
        const g = window.__game, c = g.city, n = c.neon, planes = [{ normal: { x: 0, y: -1, z: 0 }, constant: 1e6 }];
        const wait = async () => { const f0 = g.frames; while (g.frames < f0 + 3) await new Promise((r) => setTimeout(r, 100)); };
        n.mesh.material.clippingPlanes = null; n.glints.material.clippingPlanes = null;
        for (const m of c.active.values()) m.material.clippingPlanes = planes;
        await wait();
        const on = n.mesh.material.clippingPlanes === planes && n.glints.material.clippingPlanes === planes;
        for (const m of c.active.values()) m.material.clippingPlanes = null;
        await wait();
        const off = n.mesh.material.clippingPlanes === null && n.glints.material.clippingPlanes === null;
        return { on, off, drawn: n.glints.visible };
      });
      r.cut = cut;
      assert(cut.on && cut.off && cut.drawn, `the signs and streaks follow the preview's cut ${JSON.stringify(cut)}`);
    } else {
      assert(r.night.retro === 1 && r.night.flat === 1, `retro: the flat look ${JSON.stringify(r.night)}`);
      assert(r.night.motion === 0, `reduced motion: no flicker, blink or scroll ${JSON.stringify(r.night)}`);
    }
    assert.deepEqual(errors, [], `${g} page errors`);
    await ctx.close();
  }
} finally {
  await close();
}
console.log('PASS in the game', JSON.stringify(report));
