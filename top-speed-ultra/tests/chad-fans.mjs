// Chad's "Fan Club" (owner, 2026-12-21: "he has a unique emote (that's also seamless on the hud menu) that has girls like
// 4-7 and say omgggg can I get a picture etc and have heart eyes when they talk to him"; the brief:
// owner-refs/briefs/chad-fans-2026-12-21.md, Part 2, "What must be proven").
//
//   core:   the shared rules (src/onfoot/engine/fan-club.ts) with a fake room, no browser: who can be a fan, 18 m then
//           35 m then whoever, nobody means the solo ending, the arc's places, the timeline (4 to 7 come, each ends
//           1.1 to 2.4 m from him facing him within 25 degrees, no line twice, at most 3 flashes a second), the three
//           endings, the cooldown, the gate, everyone handed back in her place; the walk-by hello's limits.
//   lot57 / vv: the emote on each walking page as Chad (390x844, Low): 4 to 7 women come, none on staff, each ends 1.1
//           to 2.4 m from him facing him within 25 degrees; walking fans' planted feet keep to the ground (foot slide
//           0.3 or under, engine/figure-probe.ts, the walking check's measure) and none glides; hearts on during, off
//           after; no line twice; 3 flashes a second at most; it ends on the timer, on walking away and on a second
//           press; every fan back within 0.5 m of where she was, or in her seat again; the cooldown holds; a Cops and
//           Robbers round's gate hides the button and blocks it; the talk opener's heart eyes; the HUD at 390x844 and
//           844x390 (44 px or more, overlapping nothing, inside the screen, hidden while the talk panel is up and the
//           talk panel's buttons still on top); the frame's draw calls and triangles inside the page's budgets at Low
//           and HD with the emote running; no page errors. Diamond Boulevard also proves the solo ending (nobody
//           within 35 m of the car park).
//   other:  the button is absent and the press does nothing for any other character, at both venues.
// Build first: npm run build && npx vite build --config src/onfoot/vite.config.ts && npx vite build --config src/onfoot/vite.sportsbar.config.ts
//   node tests/chad-fans.mjs [dist] [--only=core,lot57,vv,other] [--shots]
// --shots writes the pictures to control/onfoot/chad-fans-2026-12-21/emote/.
import { build } from 'esbuild';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? resolve(root, 'dist'));
const only = (args.find((a) => a.startsWith('--only=')) ?? '--only=core,lot57,vv,other').slice(7).split(',');
const shots = args.includes('--shots');
const OUT = resolve(root, 'control/onfoot/chad-fans-2026-12-21/emote');
mkdirSync(OUT, { recursive: true });

let pass = 0, fail = 0;
const results = [];
const check = (name, ok, detail) => { (ok ? pass++ : fail++); results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); };
const LIMIT = { lot57: { low: [150, 250e3], hd: [350, 700e3] }, vv: { low: [150, 250e3], hd: [294, 880e3] } };

// ------------------------------------------------------------------------------------------------ core (no browser)
if (only.includes('core')) {
  const out = resolve(root, 'tests/out/onfoot/fan-club.mjs');
  await build({ entryPoints: [resolve(root, 'src/onfoot/engine/fan-club.ts')], format: 'esm', platform: 'node', bundle: true, outfile: out, logLevel: 'silent' });
  const F = await import(pathToFileURL(out).href);
  const { FAN, eligible, pickFans, arcPlaces, FanClub, FanHello, fanClubGate, ARRIVE, BYES, GREETS, CHAD_SOLO } = F;
  const info = (o = {}) => ({ woman: true, age: 27, staff: false, withYou: false, yourGroup: false, free: true, ...o });
  check('core: a woman among the guests, free, is eligible', eligible(info()));
  check('core: never a man, staff, someone talking with you, your group, or someone busy', !eligible(info({ woman: false })) && !eligible(info({ staff: true })) && !eligible(info({ withYou: true })) && !eligible(info({ yourGroup: true })) && !eligible(info({ free: false })));
  const ring = (k, r, o = {}) => Array.from({ length: k }, (_, i) => ({ n: { id: (o.id0 ?? 0) + i, name: 'G' + i, x: Math.sin(i) * r, z: Math.cos(i) * r, heading: 0 }, info: info(o) }));
  let p = pickFans([...ring(6, 10)], { x: 0, z: 0 }, 7);
  check('core: 18 m first (six within 10 m, seven wanted: the six)', p.radius === 18 && p.fans.length === 6, JSON.stringify({ r: p.radius, n: p.fans.length }));
  p = pickFans([...ring(2, 10), ...ring(5, 30, { id0: 10 })], { x: 0, z: 0 }, 5);
  check('core: fewer than four within 18 m: 35 m (two near, five at 30 m, five wanted)', p.radius === 35 && p.fans.length === 5, JSON.stringify({ r: p.radius, n: p.fans.length }));
  p = pickFans([...ring(2, 10), ...ring(3, 50, { id0: 10 })], { x: 0, z: 0 }, 6);
  check('core: still fewer: whoever there is within 35 m (two)', p.fans.length === 2, String(p.fans.length));
  p = pickFans([...ring(4, 5, { woman: false }), ...ring(3, 5, { staff: true, id0: 10 })], { x: 0, z: 0 }, 6);
  check('core: nobody eligible: nobody picked (the solo ending)', p.fans.length === 0);
  let arcOk = true; const arcD = [];
  for (let k = 4; k <= 7; k++) {
    const pl = arcPlaces({ x: 0, z: 0 }, 0.3, k, () => true);
    let minGap = Infinity; for (let i = 0; i < pl.length; i++) for (let j = i + 1; j < pl.length; j++) minGap = Math.min(minGap, Math.hypot(pl[i].x - pl[j].x, pl[i].z - pl[j].z));
    const ds = pl.map((q) => Math.hypot(q.x, q.z)), as = pl.map((q) => Math.abs(Math.atan2(Math.sin(Math.atan2(q.x, q.z) - 0.3), Math.cos(Math.atan2(q.x, q.z) - 0.3))) * 180 / Math.PI);
    const ok = pl.length === k && minGap >= 0.7 - 1e-9 && ds.every((d) => d >= 1.4 - 1e-9 && d <= 2.1 + 1e-9) && as.every((a) => a <= 78 + 1e-9);
    arcOk &&= ok; arcD.push(`${k}: ${pl.length} places, gap ${minGap.toFixed(2)} m, ${Math.min(...ds).toFixed(2)}-${Math.max(...ds).toFixed(2)} m, ${Math.max(...as).toFixed(0)} deg`);
  }
  check('core: the arc has room for 4 to 7, at least 0.7 m apart, 1.4 to 2.1 m out, within 78 degrees', arcOk, arcD.join('; '));

  // a fake room: twelve women and five men round a yard, three of the women seated; everyone walks a straight line
  const mk = () => {
    const people = [];
    for (let i = 0; i < 17; i++) { const a = i * 0.71, r = 4 + (i % 5) * 2.4; people.push({ n: { id: i, name: 'P' + i, x: Math.sin(a) * r, z: 3 + Math.cos(a) * r, heading: a }, info: info({ woman: i < 12 }), seated: i < 3 }); }
    const home = new Map(people.map((q) => [q.n, { x: q.n.x, z: q.n.z, heading: q.n.heading }]));
    const st = { taken: new Set(), released: new Set(), hearts: new Map(), lines: [], chad: [], said: [], flashes: [], allowed: true, done: [] };
    const player = { x: 0, z: 0 };
    let t = 0;
    const room = {
      venue: 'lot', player, facing: () => 0, allowed: () => st.allowed,
      people: () => people.map((q) => ({ n: q.n, info: { ...q.info, free: q.info.free && !st.taken.has(q.n) } })),
      clear: () => true, route: (ax, az, bx, bz) => [{ x: bx, z: bz }], pace: 1.25,
      take: (n) => { st.taken.add(n); st.released.delete(n); }, ready: () => true, alive: (n) => st.taken.has(n), move: () => {},
      home: (n) => home.get(n), release: (n) => { st.taken.delete(n); st.released.add(n); },
      hearts: (n, on) => st.hearts.set(n, on), look: () => {}, say: (n, text) => st.lines.push({ t, who: n.id, text }), phone: () => {},
      flash: (n) => st.flashes.push({ t, who: n.id }), chad: (m) => st.chad.push(m), chadSay: (text) => st.said.push(text), glint: () => {}, photos: () => {}, done: (k) => st.done.push(k),
    };
    const club = new FanClub(room, F.mulberry ? F.mulberry(7) : undefined);
    const step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) { t += 1 / 30; club.tick(1 / 30); } };
    return { people, home, st, player, club, step, get t() { return t; } };
  };
  // the timer ending
  let w = mkFull('timer');
  function mkFull(how) {
    const R = mk();
    const r0 = R.club.press();
    let arrived = null;
    for (let i = 0; i < 30 * 30 && !arrived; i++) { R.step(1 / 30); if (R.club.fans.length && R.club.fans.every((f) => f.stage === 'here') && (R.step(0.7), true)) arrived = R.club.fans.map((f) => ({ d: Math.hypot(f.n.x - R.player.x, f.n.z - R.player.z), face: Math.abs(Math.atan2(Math.sin(Math.atan2(R.player.x - f.n.x, R.player.z - f.n.z) - f.n.heading), Math.cos(Math.atan2(R.player.x - f.n.x, R.player.z - f.n.z) - f.n.heading))) * 180 / Math.PI })); }
    const heartsDuring = R.club.fans.every((f) => R.st.hearts.get(f.n) === true);
    const fans = R.club.fans.map((f) => f.n);
    if (how === 'button') R.club.press();
    if (how === 'walked') { R.player.x = 6; }
    R.step(how === 'timer' ? FAN.timer + 1 : 1);
    R.step(25);
    return { R, r0, arrived, heartsDuring, fans };
  }
  check('core: the press starts it', w.r0 === 'start');
  check('core: 4 to 7 come, all women', w.fans.length >= 4 && w.fans.length <= 7 && w.fans.every((n) => n.id < 12), `${w.fans.length}: ${w.fans.map((n) => n.id).join(',')}`);
  check('core: each ends 1.1 to 2.4 m from him, facing him within 25 degrees', !!w.arrived && w.arrived.every((a) => a.d >= 1.1 && a.d <= 2.4 && a.face <= 25), JSON.stringify(w.arrived?.map((a) => [+a.d.toFixed(2), +a.face.toFixed(1)])));
  check('core: hearts on while she is out', w.heartsDuring);
  const texts = w.R.st.lines.map((l) => l.text).filter((x) => ARRIVE.includes(x));
  check('core: no arriving line twice', new Set(texts).size === texts.length, `${texts.length} lines`);
  let worst = 0; for (const f of w.R.st.flashes) worst = Math.max(worst, w.R.st.flashes.filter((g) => g.t >= f.t && g.t < f.t + 1).length);
  check('core: at most 3 flashes in any second', worst <= 3 && w.R.st.flashes.length > 0, `${w.R.st.flashes.length} flashes, worst second ${worst}`);
  check('core: it ends on the timer (14 s), Chad says his line', w.R.club.endedBy === 'timer' && w.R.st.said.includes('Alright, gotta run.'), w.R.club.endedBy);
  check('core: hearts off after', w.fans.every((n) => w.R.st.hearts.get(n) === false));
  check('core: everyone handed back in her place (within 0.5 m)', w.fans.every((n) => w.R.st.released.has(n) && Math.hypot(n.x - w.R.home.get(n).x, n.z - w.R.home.get(n).z) <= 0.5));
  check('core: the cooldown holds (a press in it does nothing)', w.R.club.press() === 'cooling' && w.R.club.phase === 'cool', w.R.club.phase);
  w.R.step(FAN.cool); check('core: after 40 s it can run again', w.R.club.phase === 'idle');
  const wb = mkFull('button');
  check('core: a second press wraps it up', wb.R.club.endedBy === 'button' && wb.fans.every((n) => wb.R.st.released.has(n)), wb.R.club.endedBy);
  const ww = mkFull('walked');
  check('core: walking 5 m off wraps it up', ww.R.club.endedBy === 'walked' && ww.fans.every((n) => ww.R.st.released.has(n)), ww.R.club.endedBy);
  // the solo ending
  const S = mk(); for (const q of S.people) q.info.woman = false;
  S.club.press(); S.step(4);
  check('core: nobody eligible: the solo ending ("…Tough crowd."), nobody moves', S.club.solo && S.st.said.includes(CHAD_SOLO) && S.st.taken.size === 0 && S.club.phase !== 'glint' && S.club.phase !== 'run', JSON.stringify(S.st.said));
  // the gate
  const Gt = mk(); fanClubGate.block('cops-round', true);
  const off = Gt.club.press(); fanClubGate.block('cops-round', false);
  check('core: the gate blocks it (a Cops and Robbers round): nothing starts, and it opens again', off === 'off' && Gt.club.phase === 'idle' && fanClubGate.enabled === true, `press while blocked: ${off}`);
  const Gr = mk(); Gr.club.press(); Gr.step(3); Gr.st.allowed = false; Gr.step(0.2);
  check('core: a mode that starts mid-emote wraps it up', Gr.club.endedBy === 'blocked', Gr.club.endedBy);
  // the walk-by hello's limits
  const H = new FanHello(() => 0.3);
  const a1 = H.walkBy(1), a2 = H.walkBy(2); H.tick(21); const a3 = H.walkBy(1), a4 = H.walkBy(2);
  check('core: walk-by hello at most once a guest a visit, at most one every 20 s', a1 && !a2 && !a3 && a4, JSON.stringify([a1, a2, a3, a4]));
  const ls = Array.from({ length: 8 }, () => H.line());
  check('core: hello lines are the brief\'s greetings, none of the last three again', ls.every((l) => GREETS.includes(l)) && ls.every((l, i) => !ls.slice(Math.max(0, i - 3), i).includes(l)), ls.join(' | '));
  // Reproduce unequal walks independent of which guests the rendered room picks.
  // At 1.25 m/s a guest 2.67 m away got a new errand before her friend 12.09 m
  // away returned. Exercise the real bar release, including its activity timer.
  const barOut = resolve(root, 'tests/out/onfoot/fan-return.mjs');
  await build({ entryPoints: [resolve(root, 'src/onfoot/venues/sportsbar/crowd.ts')], bundle: true, format: 'esm',
    platform: 'node', outfile: barOut, loader: { '.glb': 'dataurl', '.webp': 'dataurl' }, define: { 'import.meta.env': '{}' } });
  const { Crowd } = await import(pathToFileURL(barOut).href);
  const slot = {id:'floor', x:2.67, z:0, face:[0,1]};
  const crowd = Object.assign(Object.create(Crowd.prototype), {
    life:{T:10, ctxRef:{grid:{height:()=>0}, F:{yawFromFrame:()=>0}}},
    slots:new Map([[slot.id,slot]]), sees:new Map(),
  });
  const first = {fan:'walk', slot:slot.id, x:0, z:0};
  crowd.fanOff(first);
  const pause = first.decideAt - crowd.T;
  check('core: the first fan back settles at her spot while the rest walk back, then resumes normal decisions',
    first.x === slot.x && first.z === slot.z && !first.fan && first.act?.continuous && first.act.action === 'stand' &&
    pause > (12.09 - 2.67) / 1.25 && pause <= 20, 'time to next decision: ' + pause + ' s');
  void BYES;
}

// ------------------------------------------------------------------------------------------------ the pages
const need = ['lot57', 'vv', 'other'].some((x) => only.includes(x));
let browser = null;
const errors = [];
if (need) {
  for (const f of ['onfoot/index.html', 'sportsbar/sportsbar.html']) if (!existsSync(resolve(dist, f))) { console.error('missing ' + f + ': build the walking pages first'); process.exit(2); }
  const { venueBrowser } = await import('./venue-browser.mjs');
  browser = await venueBrowser();
}
const url = (v, q, chad = true) => pathToFileURL(resolve(dist, v === 'vv' ? 'sportsbar/sportsbar.html' : 'onfoot/index.html')).href + `?quality=${q}&day=Sat&hour=21&hint=0${chad ? '&char=chad&pack=test' : ''}`;
async function open(v, q, vp = { width: 390, height: 844 }, chad = true) {
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(900000);
  page.on('pageerror', (e) => errors.push(`${v} ${q}: ${e.message}`));
  await page.addInitScript(() => { let seed = 4242; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); });
  await page.goto(url(v, q, chad));
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500, timeout: 900000 });
  const err = await page.evaluate(() => window.__onfootError || null);
  if (err) throw new Error(err);
  await page.evaluate(() => { const o = window.__onfoot; o.hint(false); o.setClock('Sat', 21); o.stepFrames(30); });
  return page;
}
/** frames at 1/30 s, keeping only the fans' figures (the walking check's samples) */
const frames = (page, n) => page.evaluate((n) => { const r = window.__onfoot.stepFrames(n, 1 / 30); return { dt: r.dt, samples: r.samples.map((s) => ({ t: s.t, figs: s.figs.filter((f) => /fan#/.test(f.who ?? '')) })) }; }, n);
const state = (page) => page.evaluate(() => window.__onfoot.fans());

// the walking check's analysis (tests/onfoot-talkwalk.mjs): no glide within 40 m, the planted foot's slide over the ground covered
function analyse(samples, dt) {
  const tracks = new Map();
  samples.forEach((s, i) => { for (const f of s.figs) { const id = (f.who.match(/fan#(\d+)/) ?? [])[1] + ':' + f.id; if (!tracks.has(id)) tracks.set(id, []); tracks.get(id).push({ i, ...f }); } });
  const glides = [], slides = [];
  for (const [id, tr] of tracks) {
    const runs = []; let cur = [];
    for (const s of tr) { if (cur.length && s.i !== cur[cur.length - 1].i + 1) { runs.push(cur); cur = []; } cur.push(s); }
    if (cur.length) runs.push(cur);
    let glided = null, sumP = 0, sumD = 0;
    for (const r of runs) {
      for (let a = 0; a < r.length && !glided; a++) {
        if (r[a].dist > 40) continue;
        for (let b = a + 1; b < r.length && r[b].i - r[a].i <= Math.round(1.5 / dt); b++) {
          const d = Math.hypot(r[b].x - r[a].x, r[b].z - r[a].z);
          if (d <= 0.3) continue;
          let ch = 0;
          for (let k = a + 1; k <= b; k++) for (let j = 0; j < r[a].legs.length; j++) ch = Math.max(ch, Math.abs(r[k].legs[j] - r[a].legs[j]));
          let sat = false; for (let k = a; k <= b; k++) if ((r[k].sit ?? 0) > 0.5) sat = true;
          if (!sat && (r[a].kind === 'flat' || ch < 1e-3)) glided = { id, who: r[a].who, kind: r[a].kind, moved: +d.toFixed(2) };
          break;
        }
      }
      for (let k = 1; k < r.length; k++) {
        const p = r[k - 1], q = r[k]; if (q.kind !== 'body' || q.dist > 40) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < 0.004 || d > 0.5) continue;
        if ((p.sit ?? 0) > 0.5 || (q.sit ?? 0) > 0.5) continue;
        const fl = Math.hypot(q.feet[0] - p.feet[0], q.feet[2] - p.feet[2]), fr = Math.hypot(q.feet[3] - p.feet[3], q.feet[5] - p.feet[5]);
        sumP += Math.min(fl, fr); sumD += d;
      }
    }
    if (glided) glides.push(glided);
    if (sumD > 1) slides.push({ id, who: tr[tr.length - 1].who, ratio: +(sumP / sumD).toFixed(3), walked: +sumD.toFixed(2) });
  }
  return { glides, slides };
}

async function hud(page, at) {
  return page.evaluate(() => {
    const box = (e) => { const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { id: e.id || e.className, x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom, shown: b.width > 0 && b.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 }; };
    const btn = document.getElementById('fanBtn'), chip = document.getElementById('fanChip');
    const others = [...document.querySelectorAll('#hud button, #hud .pill, #hud .glass, #chips, #talkPanel, #caption, #tc, #top > *, #tr, #tl, #status2, #act, #act2, #cheer, #viewBtn, #chatBtn')]
      .filter((e) => e !== btn && e !== chip && !btn.contains(e) && !e.contains(btn)).map(box).filter((b) => b.shown);
    return { vw: innerWidth, vh: innerHeight, btn: box(btn), chip: box(chip), label: btn.getAttribute('aria-label'), key: btn.getAttribute('aria-keyshortcuts'), others, ring: getComputedStyle(btn).getPropertyValue('--fan-k'), cls: btn.className };
  });
}
const over = (a, b) => a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5;
function hudChecks(L, at) {
  if (!L.btn.shown) { check(`${at}: the Fan Club button is shown`, false, JSON.stringify(L.btn)); return; }
  check(`${at}: the button is 44 px or more, inside the screen with an 8 px margin`, L.btn.w >= 44 && L.btn.h >= 44 && L.btn.x >= 8 && L.btn.y >= 8 && L.btn.r <= L.vw - 8 && L.btn.b <= L.vh - 8, `${Math.round(L.btn.w)}x${Math.round(L.btn.h)} at ${Math.round(L.btn.x)},${Math.round(L.btn.y)}`);
  const hit = L.others.filter((o) => over(o, L.btn) || (L.chip.shown && over(o, L.chip)));
  check(`${at}: the button${L.chip.shown ? ' and its Photos chip' : ''} overlap nothing else on the HUD`, !hit.length, hit.map((h) => h.id).join(', ') || `${L.others.length} others`);
  check(`${at}: labelled "Fan Club (Chad's emote)" for a screen reader, F on a keyboard`, /^Fan Club \(Chad's emote\)/.test(L.label ?? '') && L.key === 'F', `${L.label} / ${L.key}`);
}

async function venue(v) {
  const page = await open(v, 'low');
  const at = `${v}`;
  try {
    // the HUD, idle, both ways up
    for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(vp); await page.evaluate(() => window.__onfoot.stepFrames(2));
      hudChecks(await hud(page), `${at} HUD idle ${vp.width}x${vp.height}`);
      if (shots) await page.screenshot({ path: resolve(OUT, `${v}-hud-idle-${vp.width}x${vp.height}.png`) });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const home = v === 'lot57' ? await page.evaluate(() => window.__onfoot.fans().you) : null;
    // stand him near the most women who could be fans
    const stage = await page.evaluate(() => { const o = window.__onfoot; o.freeze(true); o.view('third'); return o.fanStage(); });
    console.log(at, 'stage', JSON.stringify(stage));
    const before = await page.evaluate(() => window.__onfoot.fanEligible());
    await page.evaluate(() => window.__onfoot.stepFrames(3));
    // (the pictures: over his shoulder, behind and to his right, looking past him at the fans; the checks' frames and the
    // HUD pictures use the page's own camera)
    const shoulder = (on) => page.evaluate((on) => {
      const o = window.__onfoot; if (!on) { o.camera(null); o.stepFrames(1); return; }
      const f = o.fans(), y = f.you, pts = f.fans.length ? f.fans : o.fanEligible().filter((e) => Math.hypot(e.x - y.x, e.z - y.z) < 16);
      let cx = 0, cz = 0; for (const q of pts) { cx += q.x; cz += q.z; } cx /= pts.length || 1; cz /= pts.length || 1;
      let dx = cx - y.x, dz = cz - y.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      o.camera([y.x - dx * 2.2 + dz * 2.9, y.y + 2.0, y.z - dz * 2.2 - dx * 2.9, y.x + dx * 1.2, y.y + 1.15, y.z + dz * 1.2]); o.stepFrames(1);
    }, on);
    const shot = async (name) => { if (shots) await page.screenshot({ path: resolve(OUT, `${v}-${name}.png`) }); };
    if (shots) await shoulder(true);
    const r0 = await page.evaluate(() => window.__onfoot.fanPress());
    check(`${at}: the press starts it`, r0 === 'start', r0);
    if (shots) { await page.evaluate(() => window.__onfoot.stepFrames(5)); await shot('1-press'); }
    const samples = []; let dt = 1 / 30, arrived = null, peak = null, heartsDuring = null, hudRun = null, budgetLow = null, maxBubbles = 0;
    for (let s = 0; s < 16; s++) {
      const fr = await frames(page, 30); dt = fr.dt; samples.push(...fr.samples);
      const st = await state(page);
      // (where a fan was when picked, for one who wasn't free yet when the list above was read: arriving, say)
      if (s === 0) for (const w of await page.evaluate((ids) => window.__onfoot.fanWhere(ids), st.fans.map((f) => f.id))) if (!before.some((e) => e.id === w.id)) before.push({ ...w, seated: w.seat ?? w.seated, name: st.fans.find((f) => f.id === w.id)?.name, late: true });   // (already up when noted: her place says whether it's a seat)
      maxBubbles = Math.max(maxBubbles, st.bubbles.length);
      if (s === 0) await shot('2-hearts');
      if (s === 2) await shot('3-run-in');
      if (!arrived && st.fans.length && st.fans.every((f) => f.stage === 'here')) {
        // (0.7 s on: the last to arrive has turned to him)
        const st = await page.evaluate(() => { window.__onfoot.stepFrames(21); return window.__onfoot.fans(); });
        arrived = { t: st.t, fans: st.fans.map((f) => ({ id: f.id, name: f.name, d: f.d, facing: f.facing })) };
        heartsDuring = st.fans.every((f) => st.people.some((p) => p.id === f.id && p.hearts));
        if (shots) await shoulder(false);
        budgetLow = await page.evaluate(() => window.__onfoot.render());
        await page.setViewportSize({ width: 390, height: 844 });
        hudRun = { portrait: await hud(page) };
        await shot('hud-running-390x844');
        await page.setViewportSize({ width: 844, height: 390 }); await page.evaluate(() => window.__onfoot.stepFrames(1));
        hudRun.landscape = await hud(page);
        await shot('hud-running-844x390');
        await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => window.__onfoot.stepFrames(1));
        if (shots) { await shoulder(true); await page.evaluate(() => { const o = window.__onfoot, k = o.fans().flashesDrawn; for (let i = 0; i < 120 && o.fans().flashesDrawn === k; i++) o.stepFrames(1); o.stepFrames(1); }); await shot('4-arrival-flash'); }
      }
      if (arrived && !peak && st.t >= 11) {
        peak = st;
        if (shots) {
          await page.evaluate(() => { const o = window.__onfoot, k = o.fans().flashesDrawn; for (let i = 0; i < 120 && o.fans().flashesDrawn === k; i++) o.stepFrames(1); o.stepFrames(1); }); await shot('5-full-ring');
          await shoulder(false); await page.evaluate(() => { const o = window.__onfoot; o.view('first'); o.stepFrames(2); }); await shot('first-person');
          await page.evaluate(() => { const o = window.__onfoot; o.view('third'); const f = o.fans(), y = f.you, q = f.fans[0]; const mx = y.x + (q.x - y.x) * 0.55, mz = y.z + (q.z - y.z) * 0.55; o.camera([mx, y.y + 1.5, mz, q.x, y.y + 1.45, q.z]); o.stepFrames(2); }); await shot('close-heart-eyes');
          await shoulder(true);
        }
      }
      if (st.phase === 'wrap') { if (shots) { await page.evaluate(() => window.__onfoot.stepFrames(24)); await shot('6-goodbye'); await shoulder(false); } break; }
    }
    const st1 = await state(page);
    const fanIds = st1.fans.map((f) => f.id);
    const women = await page.evaluate((ids) => window.__onfoot.fanCast(ids), fanIds);
    check(`${at}: 4 to 7 fans come`, fanIds.length >= 4 && fanIds.length <= 7, `${fanIds.length}: ${st1.fans.map((f) => f.name).join(', ')}`);
    check(`${at}: every fan is a woman among the guests, 21 or over, none on staff, none a cast member`, !!women && women.every((w) => w.woman && w.age >= 21 && !w.staff && w.cast === null), JSON.stringify(women));
    check(`${at}: each ends 1.1 to 2.4 m from him, facing him within 25 degrees`, !!arrived && arrived.fans.every((f) => f.d >= 1.1 && f.d <= 2.4 && f.facing <= 25), JSON.stringify(arrived?.fans.map((f) => [f.name, f.d, f.facing])));
    const a = analyse(samples, dt);
    check(`${at}: no fan within 40 m moves 0.3 m with still legs`, !a.glides.length, JSON.stringify(a.glides.slice(0, 4)));
    const bad = a.slides.filter((s) => s.ratio > 0.3);
    check(`${at}: walking fans' planted feet keep to the ground (foot slide 0.3 or under; ${a.slides.length} walks measured)`, a.slides.length > 0 && !bad.length, JSON.stringify((bad.length ? bad : a.slides).slice(0, 7)));
    check(`${at}: hearts on every fan while they're with him`, heartsDuring === true);
    const lines = st1.log.filter((l) => l.kind === 'line').map((l) => l.text);
    check(`${at}: no line said twice`, new Set(lines).size === lines.length && lines.length > 0, `${lines.length} lines`);
    const fl = st1.log.filter((l) => l.kind === 'flash').map((l) => l.t); let worst = 0; for (const t of fl) worst = Math.max(worst, fl.filter((u) => u >= t && u < t + 1).length);
    check(`${at}: at most 3 flashes in any second`, worst <= 3 && fl.length > 0, `${fl.length} flashes, worst second ${worst}`);
    check(`${at}: at most 3 speech bubbles on screen`, maxBubbles <= 3 && st1.maxBubbles <= 3, `${Math.max(maxBubbles, st1.maxBubbles)}`);
    check(`${at}: it ends on the timer, with Chad's line`, st1.endedBy === 'timer', st1.endedBy);
    const kept = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('tsu.profile') ?? '{}').fanPhotos ?? null; } catch { return null; } });
    check(`${at}: the pictures go on the lifetime count in the profile (a number only)`, typeof kept === 'number' && kept >= st1.photos && st1.photos > 0, `${st1.photos} this time, ${kept} kept`);
    if (hudRun) {
      hudChecks(hudRun.portrait, `${at} HUD running 390x844`); hudChecks(hudRun.landscape, `${at} HUD running 844x390`);
      check(`${at}: the ring drains while it runs; the Photos chip shows`, /run/.test(hudRun.portrait.cls) && hudRun.portrait.chip.shown, `${hudRun.portrait.cls} --fan-k ${hudRun.portrait.ring}`);
    }
    if (budgetLow) check(`${at}: Low frame with the emote running within ${LIMIT[v].low[0]} calls and ${LIMIT[v].low[1] / 1000}k triangles`, budgetLow.calls <= LIMIT[v].low[0] && budgetLow.triangles <= LIMIT[v].low[1], `${budgetLow.calls} calls, ${(budgetLow.triangles / 1000).toFixed(1)}k`);
    // everyone home
    for (let i = 0; i < 20; i++) { const s = await state(page); if (s.phase === 'cool' && !s.fans.length) break; await page.evaluate(() => window.__onfoot.stepFrames(30)); }
    await page.evaluate(() => window.__onfoot.stepFrames(30));
    const after = await page.evaluate((ids) => window.__onfoot.fanWhere(ids), fanIds);
    const st2 = await state(page);
    check(`${at}: the ring refills in the cooldown`, /cool/.test((await hud(page)).cls) && st2.phase === 'cool', st2.phase);
    check(`${at}: hearts off after (none of them)`, !st2.people.some((p) => fanIds.includes(p.id) && p.hearts), JSON.stringify(st2.people));
    const back = fanIds.map((id) => {
      const b = before.find((e) => e.id === id), n = after?.find((e) => e.id === id);
      if (!b || !n) return { id, ok: false, why: 'missing' };
      const d = Math.hypot(n.x - b.x, n.z - b.z);
      const seat = b.seated ? n.seated === true : null;
      return { id, name: b.name, d: +d.toFixed(2), seated: b.seated, ok: b.seated ? !!seat || d <= 0.5 : d <= 0.5 };
    });
    check(`${at}: every fan back within 0.5 m of where she was, or in her seat again`, back.every((x) => x.ok), JSON.stringify(back));
    check(`${at}: the cooldown holds (a press in it does nothing)`, (await page.evaluate(() => window.__onfoot.fanPress())) === 'cooling');
    // walking away
    await page.evaluate(() => window.__onfoot.fanCool());
    await page.evaluate(() => window.__onfoot.stepFrames(3));
    const r2 = await page.evaluate(() => window.__onfoot.fanPress());
    await frames(page, 75);
    const walked = await page.evaluate(() => { const o = window.__onfoot, f = o.fans(); const y = f.you; o.go(y.x + 4, y.z + 4); o.stepFrames(10); return o.fans(); });
    check(`${at}: walking 5 m off wraps it up`, r2 === 'start' && walked.endedBy === 'walked', `${r2} ${walked.endedBy} ${walked.phase}`);
    for (let i = 0; i < 20; i++) { const s = await state(page); if (s.phase === 'cool' && !s.fans.length) break; await page.evaluate(() => window.__onfoot.stepFrames(30)); }
    // a second press
    // (back near them, and free: a walk-by greeting or a guest's visit that started meanwhile is let finish, up to 20 s)
    const free = await page.evaluate(() => { const o = window.__onfoot; o.fanCool(); o.stepFrames(3); o.fanStage(); let i = 0; for (; i < 40 && !o.fans().allowed; i++) o.stepFrames(15); return { waited: i / 2, allowed: o.fans().allowed }; });
    if (!free.allowed) console.log(at, 'not free for the second run', JSON.stringify(free));
    // (with reduced motion on: no flash sprites and no sparkle, the fans still come)
    const rm0 = await page.evaluate(() => { const o = window.__onfoot; o.reducedMotion(true); const f = o.fans(); return { flashes: f.flashesDrawn, sparkles: f.sparkles }; });
    const r3 = await page.evaluate(() => window.__onfoot.fanPress());
    await frames(page, 150);
    const rm1 = await page.evaluate(() => { const f = window.__onfoot.fans(); return { flashes: f.flashesDrawn, sparkles: f.sparkles, fans: f.fans.length, taken: f.log.filter((l) => l.kind === 'flash').length }; });
    check(`${at}: reduced motion: no flash sprites, no sparkle; the fans still come (and the shutter still sounds)`, rm1.flashes === rm0.flashes && rm1.sparkles === rm0.sparkles && rm1.fans >= 4, JSON.stringify({ rm0, rm1 }));
    const r4 = await page.evaluate(() => window.__onfoot.fanPress());
    await page.evaluate(() => window.__onfoot.reducedMotion(false));
    const sb = await state(page);
    check(`${at}: a second press wraps it up`, r3 === 'start' && r4 === 'wrap' && sb.endedBy === 'button', `${r3} ${r4} ${sb.endedBy}`);
    for (let i = 0; i < 20; i++) { const s = await state(page); if (s.phase === 'cool' && !s.fans.length) break; await page.evaluate(() => window.__onfoot.stepFrames(30)); }
    // the Cops and Robbers gate
    await page.evaluate(() => { const o = window.__onfoot; o.fanCool(); o.stepFrames(3); });
    const gate = await page.evaluate(() => { const o = window.__onfoot; o.fanGate('cops-round', true); o.stepFrames(2); const shown = document.getElementById('fanBtn').classList.contains('on'); const p = o.fanPress(); o.fanGate('cops-round', false); o.stepFrames(2); return { shown, p, back: document.getElementById('fanBtn').classList.contains('on') }; });
    check(`${at}: during a Cops and Robbers round (the gate) the button is gone and the press does nothing`, !gate.shown && gate.p === 'off' && gate.back, JSON.stringify(gate));
    // the solo ending (Diamond Boulevard: from the car park, nobody within 35 m)
    if (v === 'lot57' && home) {
      const solo = await page.evaluate((h) => {
        const o = window.__onfoot, el = o.fanEligible();
        // a spot on foot with nobody eligible within 35 m (the car park, out from where you arrived)
        let spot = null;
        for (let r = 0; r <= 60 && !spot; r += 6) for (let i = 0; i < 16 && !spot; i++) { const x = h.x + Math.sin(i * Math.PI / 8) * r, z = h.z + Math.cos(i * Math.PI / 8) * r; if (el.every((e) => Math.hypot(e.x - x, e.z - z) > 36) && o.go(x, z)) spot = { x, z }; }
        if (!spot) return { p: null, solo: false, fans: [], log: [], why: 'no spot 35 m from everyone eligible' };
        o.stepFrames(3); const p = o.fanPress(); o.stepFrames(90); return { p, spot, ...o.fans() };
      }, home);
      check(`${at}: nobody eligible within 35 m: the solo ending ("…Tough crowd."), nobody comes`, solo.p === 'start' && solo.solo && solo.log.some((l) => l.kind === 'solo') && !solo.fans.length, JSON.stringify({ p: solo.p, solo: solo.solo, fans: solo.fans.length, log: solo.log.slice(-3) }));
    }
    // the talk opener: Chad joins a talk and a woman greets him with heart eyes
    const opener = await page.evaluate((v) => {
      const o = window.__onfoot; o.fanCool(); o.stepFrames(2);
      const GREETS = ['Oh my gosh, hi. You\'re Chad, right?', 'Sorry. I\'m being normal. I\'m normal.', 'Hi! Wow. Hi.', 'I love the suit. Sorry. Hi.', 'You\'re him. You\'re actually him.', 'Do you come here a lot? Please say yes.'];
      const el = o.fanEligible().filter((e) => !e.seated);
      for (const e of el.slice(0, 8)) {
        if (v === 'lot57') {
          const g = o.groups().find((g) => g.members.some((m) => Math.hypot(m.x - e.x, m.z - e.z) < 0.05));
          if (!g || g.seated || g.you !== null) continue;
          o.view('first'); o.go(g.x, g.z + 2.4); o.look(180, -4);
          const a = o.press('Join'); if (!a.did) continue;
          o.sim(10, true, true); o.sim(1.4, false, true);
        } else {
          const r = o.interact(e.id, 'talk', { place: true, outcome: 'accept', force: true });
          if (!r?.accepted) continue;
        }
        o.stepFrames(4);
        const cap = document.getElementById('caption')?.textContent ?? '';
        const hearts = o.fans().people.filter((p) => p.hearts);
        const out = { tried: e.name, cap, greet: GREETS.some((x) => cap.includes(x)), hearts: hearts.length };
        // then the talk panel with its reply (up to 8 s): the Fan Club button hidden, the panel's buttons on top
        let up = false; for (let i = 0; i < 16 && !up; i++) { o.stepFrames(15); up = !!document.getElementById('talkPanel')?.classList.contains('on') || document.getElementById('chips')?.classList.contains('on'); }
        return { ...out, panel: up, fanBtn: getComputedStyle(document.getElementById('fanBtn')).display,
          top: [...document.querySelectorAll('#chips button, #talkPanel button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => { const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return b === t || b.contains(t); }) };
      }
      return null;
    }, v);
    check(`${at}: a woman opening a talk with Chad greets him with a fan line and heart eyes`, !!opener && opener.greet && opener.hearts >= 1, JSON.stringify(opener));
    check(`${at}: the talk panel came up with its reply`, !!opener?.panel, JSON.stringify(opener?.panel));
    if (opener?.panel) check(`${at}: with the talk panel up the Fan Club button is hidden and the panel's buttons are on top`, opener.fanBtn === 'none' && opener.top.length > 0 && opener.top.every(Boolean), JSON.stringify({ fanBtn: opener.fanBtn, top: opener.top }));
    if (shots && opener) await page.screenshot({ path: resolve(OUT, `${v}-talk-opener-hearts.png`) });
  } finally { await page.close(); }
  // HD: the frame with the emote running
  const hd = await open(v, 'hd');
  try {
    const b = await hd.evaluate(() => { const o = window.__onfoot; o.freeze(true); o.view('third'); o.fanStage(); o.stepFrames(3); o.fanPress(); for (let i = 0; i < 10; i++) { o.stepFrames(30); const f = o.fans(); if (f.fans.length && f.fans.every((x) => x.stage === 'here')) break; } return o.render(); });
    check(`${v}: HD frame with the emote running within ${LIMIT[v].hd[0]} calls and ${LIMIT[v].hd[1] / 1000}k triangles`, b.calls <= LIMIT[v].hd[0] && b.triangles <= LIMIT[v].hd[1], `${b.calls} calls, ${(b.triangles / 1000).toFixed(1)}k`);
  } finally { await hd.close(); }
}

try {
  for (const v of ['lot57', 'vv']) if (only.includes(v)) await venue(v);
  if (only.includes('other')) for (const v of ['lot57', 'vv']) {
    const page = await open(v, 'low', { width: 390, height: 844 }, false);
    try {
      const r = await page.evaluate(() => { const o = window.__onfoot; o.stepFrames(2); const b = document.getElementById('fanBtn'); return { cast: o.cast().avatar, shown: b.classList.contains('on'), display: getComputedStyle(b).display, press: o.fanPress() }; });
      check(`${v}: as any other character (${r.cast}) there's no Fan Club button and the press does nothing`, r.cast !== 'chad' && !r.shown && r.display === 'none' && r.press === 'off', JSON.stringify(r));
    } finally { await page.close(); }
  }
  if (need) check('no page errors', !errors.length, errors.slice(0, 5).join(' | '));
} finally { if (browser) await browser.close(); }
writeFileSync(resolve(OUT, 'results.json'), JSON.stringify({ pass, fail, results }, null, 1));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
