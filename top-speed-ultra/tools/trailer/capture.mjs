// The trailer's deterministic capture: real in-game footage, frame by frame (control/trailer/TRAILER_PLAN.md).
//   node tools/trailer/capture.mjs --build=<dir with top-speed-ultra.html> --shot=s3-cockpit --out=<dir> [--ref] [--size=1920x1080]
// --ref records one reference frame (the shot's middle) instead of every frame; --at=10,40,80 records those frames. Shots are in shots.mjs.
//
// How it stays deterministic:
// - Math.random is a seeded generator (mulberry32), reseeded with the shot's seed just before the warm-up drive, so
//   traffic spawns and the drive are the same every run.
// - requestAnimationFrame and performance.now run on a virtual clock once a shot starts recording: each __tick
//   advances exactly 1000/30 ms and runs the game's frame once, so the game simulates exactly 1/30 s (four of its
//   1/120 s steps) per recorded frame however slowly SwiftShader renders it.
// - The warm-up drive is the game's own fastForward (the fixed step, the autopilot) with the game paused
//   (setPaused), so where the car is when recording starts does not depend on load time.
// - Adaptive quality (the frame-time governor) is off; the camera is one of the game's own (setCam), and for the
//   cinematic camera the shot is pinned (cineShot, cineT) so its move starts at its beginning.
import { chromium } from 'playwright';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SHOTS, UPDATE, V60_SHOTS, PROMO_SHOTS, AFTER_DARK, BAR } from './shots.mjs';
import { DRIFT_SRC } from './drift.mjs';
import { RIG_SRC } from './rig.mjs';
import { WALK_SRC } from './walk.mjs';

const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const REF = process.argv.includes('--ref');
const FPS = 30, MS = 1000 / FPS;
const GAME = path.join(path.resolve(opt('build', 'dist')), 'top-speed-ultra.html');
if (!existsSync(GAME)) { console.error(`No build at ${GAME}`); process.exit(2); }
// Optional second-unit negatives. Keep the old promos and their shot ids usable.
const unit = opt('unit', '');
const ALL = unit === 'night' ? (await import('./v2-night.mjs')).NIGHT
  : unit === 'heat' ? (await import('./v2-heat.mjs')).HEAT
  : unit === 'friday' ? (await import('./v2-friday.mjs')).FRIDAY
  : [...SHOTS, ...UPDATE, ...V60_SHOTS, ...PROMO_SHOTS, ...AFTER_DARK];
if (unit && !['night','heat','friday'].includes(unit)) throw Error('Unknown unit: ' + unit);
const shot = ALL.find((s) => s.id === opt('shot', ''));
if (!shot) { console.error(`--shot= one of ${ALL.map((s) => s.id).join(', ')}`); process.exit(2); }
// a shot may render bigger than the frame and keep a 1920x1080 window of it (clip: [x, y, w, h] in the render's pixels):
// a longer lens from the same game camera, no resampling
// (the promo, 2026-12-16: `dpr` renders the page at a phone's CSS size, W/dpr x H/dpr, with that device pixel ratio, so
// the game lays out its phone UI and the screenshot is still W x H pixels; a clip is then in CSS pixels)
const [W, H] = opt('size', shot.size ?? '1920x1080').split('x').map(Number);
const DPR = Number(opt('dpr', shot.dpr ?? 1));
const CLIP = shot.clip ? { x: shot.clip[0], y: shot.clip[1], width: shot.clip[2], height: shot.clip[3] } : undefined;
const OUT = path.resolve(opt('out', 'trailer-frames'));
const RANGE = opt('range', '') ? opt('range', '').split('-').map(Number) : null;
const frames = shot.frames ?? Math.round(shot.bars * BAR * FPS);

async function run(variant, dir) {
  const s = { ...shot, ...(variant ?? {}), renderH: Math.round(H / DPR) };
  // (2026-12-23) --range=40-79: one part of a T2 shot, so two browsers can share it. The drive is simulated from its own
  // frame 0 in every part (same seed, same frames), but nothing is drawn until `lead` frames before the part's first
  if (RANGE && s.t2) s.t2 = { ...s.t2, drawFrom: RANGE[0] - Number(opt('lead', 12)) };
  // (T3 Friday Night) a scripted walk (walk.mjs): the shot's own `run`, as source. And the pace of the page's clock on a
  // drive: 1 is real time, 2 is twice the game's time in every frame, or [[from frame, pace], ...]
  const walk = s.onfoot?.run ? String(s.onfoot.run) : '';
  if (walk) s.onfoot = { ...s.onfoot, run: undefined };
  const paceAt = (f) => (Array.isArray(s.pace) ? s.pace.reduce((v, [at, k]) => (f >= at ? k : v), 1) : s.pace ?? 1);
  mkdirSync(dir, { recursive: true });
  const mesa = process.env.TRAILER_ANGLE === 'gl-egl';
  const args = [...(mesa ? ['--use-angle=gl-egl', '--use-gl=angle', '--ozone-platform=headless'] : ['--use-angle=swiftshader']), '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ args, executablePath: process.env.TRAILER_CHROME })
    .catch(error => {
      if (process.env.TRAILER_CHROME || !existsSync('/opt/pw-browsers/chromium')) throw error;
      return chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' });
    });
  // (2026-12-23) a drive loads and is staged at half the size (a quarter of the pixels), then goes to full size before it settles
  const half = !s.onfoot && !s.menu && !s.reveal, T0 = Date.now(), mark = (w) => console.error(`${w} ${((Date.now() - T0) / 1000).toFixed(0)} s`);
  const ctx = await browser.newContext({ viewport: half ? { width: Math.round(W / DPR / 2), height: Math.round(H / DPR / 2) } : { width: Math.round(W / DPR), height: Math.round(H / DPR) }, deviceScaleFactor: DPR, reducedMotion: 'no-preference' });
  await ctx.addInitScript(({ s }) => {
    const settings = { quality: s.quality, qualityChosen: true, adaptive: false, density: s.density ?? 'moderate', owner: s.owner ?? true, look: 'ultra',
      theme: 'dark', time: s.time, weather: s.weather ?? 'clear', start: s.start ?? 'I-405 North', exit: '', style: s.style ?? 'standard',
      showFps: false, showPerf: false, showTouch: false, master: 0, music: 0 };
    if (s.handling != null) settings.handling = s.handling;   // (S5: the Simulation end of Handling, traction control off, as a player drifting picks)
    if (s.paint != null) settings.paints = { [s.car]: s.paint };
    if (s.settings) Object.assign(settings, s.settings);      // (T3: who you are on foot, and any other setting of the game's own)
    localStorage.setItem('tsu.settings', JSON.stringify(settings));
    localStorage.setItem('tsu.ownerCar', s.car);
    for (const [k, v] of Object.entries(s.local ?? {})) localStorage.setItem(k, JSON.stringify(v));   // (T1: a kit the shot's car wears)
    let a = 1;
    const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    Math.random = rnd;
    window.__reseed = (n) => { a = n >>> 0; };
    const realNow = performance.now.bind(performance), realRaf = window.requestAnimationFrame.bind(window);
    let det = false, vt = 0, q = [];
    performance.now = () => (det ? vt : realNow());
    window.requestAnimationFrame = (cb) => { if (!det) return realRaf(cb); q.push(cb); return 1e6 + q.length; };
    window.__det = () => { if (!det) { vt = realNow(); det = true; } };
    window.__tick = (ms) => { vt += ms; const c = q; q = []; for (const f of c) f(vt); return c.length; };
  }, { s });
  if (s.touch) await ctx.addInitScript(() => localStorage.setItem('tsu.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tsu.settings')), showTouch: true })));   // (T2) the game's own "On-screen pedals"
  const page = await ctx.newPage();
  page.setDefaultTimeout(unit ? 900000 : 240000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(GAME).href + (s.onfoot ? `?venue=${s.onfoot.venue}` : ''));
  if (s.onfoot) await page.waitForFunction(() => window.__onfoot?.ready, null, { timeout: 900000 });
  else await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 240000 });
  await page.waitForTimeout(1500);
  mark('loaded');
  // (2026-12-23) adaptive: false in the saved settings is not enough: Ultra switches it back on as it loads (settings.ts), and
  // at a capture's pace the frame governor takes the wet street's mirror, the bloom, the shadows and the resolution away
  // within a second or two. Off for good here, with the ladder all the way up; each frame's log says so (`gov`)
  await page.evaluate(() => { const g = window.__game; if (g?.gov) { g.govOn = () => false; g.govLadder(false); } });
  // until the shot is staged the menu, the attract drive and the loading draw one frame in five (nobody keeps them; the
  // game's own warm-up still gets frames to compile with)
  if (half) await page.evaluate(() => { const g = window.__game, own = g.draw; let k = 0; g.draw = function (...a) { if (k++ % 5 === 0) own.apply(g, a); }; window.__undim = () => { delete g.draw; if (g.draw !== own) g.draw = own; }; });
  // (the promo) a profile set up for the shot, on the game's own progress and profile objects, before anything starts:
  // `progress` the miles and the longest Heat 5 chase (Founders' Road's two goals), `hyperEarned` the Hypercar earned
  // there, so with owner mode off (`owner: false`) the car is the standard OC Hypercar a player earns, not the Founder
  // Edition (no Glacier Silver, no Founder Ice lights); `car` the profile's car
  if (s.setup) console.error('setup', JSON.stringify(await page.evaluate(({ u }) => {
    const g = window.__game, pr = g.progress.s;
    if (u.miles != null) pr.miles = u.miles;
    if (u.chase != null) pr.hyper.chase = u.chase;
    if (u.hyperEarned) pr.hyper.earnedAt = Date.now();
    if (u.car) { g.profile.p.car = u.car; g.applyCarChoice(); }
    return { car: g.carId, edition: g.hypercarEdition, founders: g.progress.founders().text };
  }, { u: s.setup })));

  if (s.onfoot) {
    // on foot at a venue: the venue's own Ultra, its pose (Saturday 9 PM at the bar), the frame loop frozen so only
    // walkStep draws; then a few steps so the crowd and the programs are in
    const info = await page.evaluate(({ o }) => {
      const f = window.__onfoot; f.setQuality?.('ultra');
      const pose = o.pose && f.pose ? f.pose(o.pose) : null;
      if (o.clock) f.setClock(o.clock[0], o.clock[1]);
      if (o.at) { f.view(o.view ?? 'first'); f.go(o.at[0], o.at[1]); }
      if (o.look) f.look(o.look[0], o.look[1]);
      if (o.world) f.sim(o.world, false, true);   // unrendered seconds with everyone animated, so the crowd is all built and in place
      if (f.walkStep) f.freeze?.(true);
      return { pose, stats: f.stats?.(), has: Object.keys(f).filter((k) => /walk|freeze|render|sim|camera/.test(k)) };
    }, { o: s.onfoot });
    console.error(JSON.stringify(info).slice(0, 600));
  } else if (s.reveal) {
    // the garage's Founder reveal stage (Game.openReveal), drawn into a full-frame canvas over the page
    await page.evaluate(({ W, H, show }) => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.id = 'trailer-stage';
      cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99999;background:#000';
      document.body.appendChild(cv);
      const g = window.__game;
      g.openReveal(cv, false, show);
      if (show) g.showDoors(false);
      else g.playReveal('reveal');
      g.revealHold(0);
    }, { W, H, show: s.garage ? { car: s.car, paint: s.paint, butterfly: true, reveal: true } : undefined });
    await page.waitForFunction(() => { const g = window.__game; return g.rv?.compiled; }, null, { timeout: 240000 });
  } else if (s.menu) {
    // (the promo: `pick` clicks the menu's own controls first, as a player would, e.g. a car card in the strip)
    for (const sel of s.pick ?? []) { await page.locator(sel).first().click(); await page.waitForTimeout(1200); }
    await page.evaluate(({ s }) => { const g = window.__game; g.setPaused(true); window.__reseed(s.seed); g.fastForward(s.warm, {}, 31); g.cineShot = s.cine; g.cineT = 0; g.setPaused(false); }, { s });
  } else {
    // a drift shot reseeds before the run starts too, as drift-search.mjs does, so its traffic is the searched one
    if (s.drift) await page.evaluate((n) => window.__reseed(n), s.drift.seed);
    if (s.mode === 'pursuit') await page.locator('.mode-cell.pursuit > [role="radio"]').click();
    else await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 240000 });
    mark('started'); await page.evaluate(() => window.__undim?.());
    // (T3) Pursuit on Anaheim's streets: started again there, as tests/anaheim-pursuit.mjs and the menu banners' capture do
    if (s.street) {
      await page.evaluate(async (at) => { const g = window.__game; g.hold?.(true); await g.start('survival', at, 'medium', { explicitStart: true }); g.hold?.(false); g.skipIntro?.(); }, s.street);
      await page.waitForFunction(() => window.__game.inAnaheim && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 1200000, polling: 500 });
      if (!s.hud) await page.evaluate(() => { window.__game.renderRearView = () => {}; });   // its mirror inset is part of the HUD
    }
    // (the promo: `place` puts the car on the freeway `before` metres short of an Anaheim exit ramp's junction, as the
    // suite's street-prompt check does, in `lane` (-1: the outside lane, the exit's side) at `v` m/s; the roads and
    // terrain round it are built (the game's prebuild) and the traffic refilled before the warm-up)
    if (s.place) console.error('place', JSON.stringify(await page.evaluate(async ({ pl }) => {
      const g = window.__game, ramp = g.net.paths[pl.ramp], j = ramp.inc.find((k) => k.to.main), m = j.to;
      g.setPaused(true);
      g.placeCar(m, Math.max(5, j.toS - pl.before), pl.lane < 0 ? m.lanes - 1 : pl.lane, pl.v);
      await g.prebuild('', 0, 1); g.ev.loading(false);
      g.traffic.fill(g.view());
      return { main: m.label, lanes: m.lanes, s: Math.round(g.phys.s), junction: Math.round(j.toS) };
    }, { pl: s.place })));
    // (T1 After Dark) the camera on rails (rig.mjs): the car on its mark, standing, before the warm-up fills the traffic
    if (s.rig || s.at) console.error('rig', JSON.stringify(await page.evaluate(async ({ s, src }) => { window.__rig = eval(src)(window.__game, s); return window.__rig.place(); }, { s, src: RIG_SRC })));
    await page.evaluate(({ s, src }) => {
      const g = window.__game, d = s.drift;
      g.setPaused(true);
      window.__reseed(d ? d.seed : s.seed);
      const cruise = d ? d.cruise : (s.cruise ?? 31), step = 4 / 120 - 1e-6;
      const want = () => (!d ? null : d.lane === 'mid' ? Math.floor(g.path.lanes / 2) : (d.dir > 0) === (d.lane === 'near') ? 0 : g.path.lanes - 1);
      if (d) { for (let k = 0; k < d.warm * 30; k++) { g.apLane = want(); g.fastForward(step, {}, cruise); } }   // drift-search.mjs's warm-up
      else g.fastForward(s.warm, {}, cruise);
      g.setCam(s.cam);
      if (s.cam === 'cinematic') { g.cineShot = s.cine; g.cineT = 0; }
      // the player's controls come from the script, once a frame: the game's own autopilot at the shot's cruise, or
      // the drift controller (drift.mjs). A drift shot also gets exactly four 1/120 s steps a frame (the game's
      // accumulator could give 3 or 5 on a rounding), as the search simulated it, and a per-frame log.
      const drift = d ? eval(src) : null, st = { t: 0, rec: false, log: [], c0: 0 };
      g.__trailer = st;
      if (s.at) { if (s.warm) window.__rig.mark(); }
      g.input.update = (dt) => {
        const c = g.input.c;
        if (window.__rig?.steer(c)) { if (st.rec) st.t += 1 / 30; return; }   // (a rig shot drives itself)
        if (d) { g.apLane = want(); g.acc = 1e-9 + 1 / 30 - dt; }   // the frame then adds dt: exactly 1/30 s, four steps
        const mine = d && st.rec && drift(st.t, g, c, d);
        if (!mine) { c.handbrake = false; g.autopilot(c, cruise); }
        if (s.back) c.lookBack = true;   // the game's own look-back view, held
        if (st.rec) st.t += 1 / 30;
      };
      // a film camera for Pursuit (s.film): the game's own frame, shot from behind the nearest patrol car with the
      // player's car ahead of it, a long lens. Only the camera is placed; the drive, the patrol cars and the draw are the game's.
      if (s.film) {
        // (the promo: `film` may be a list of set-ups, each from its `from` recorded frame on: a cut between two camera
        // positions within one drive, with no ease across the cut)
        const films = Array.isArray(s.film) ? s.film : [s.film], draw = g.draw.bind(g), V = g.camera.position.constructor, up = new V(0, 1, 0), M = new g.camera.matrix.constructor();
        let sx = null, F = films[0];
        if (!s.hud) g.renderRearView = () => {};   // Pursuit's rear-view inset is part of the HUD: off with it
        g.draw = (now, dt) => {
          const k = films.reduce((a, x, i) => ((g.__frame ?? -1) >= (x.from ?? 0) ? i : a), 0);
          if (films[k] !== F) { F = films[k]; sx = null; }
          const P = g.phys, cops = g.traffic.cops.filter((c) => Math.hypot(c.x - P.x, c.z - P.z) < (F.within ?? 90));
          cops.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
          const c = cops[0];
          if (c) {
            const root = g.car.root.position, ox = root.x - P.x, oz = root.z - P.z, cx = c.x + ox, cz = c.z + oz, dx = root.x - cx, dz = root.z - cz, L = Math.hypot(dx, dz) || 1, fx = dx / L, fz = dz / L;
            const mx = cx + dx * (F.mid ?? 0.5), mz = cz + dz * (F.mid ?? 0.5);   // 'profile': from the side of the gap between the two cars
            const want = F.mode === 'profile' ? new V(mx + fx * (F.fwd ?? 0) + fz * F.side, root.y + F.y, mz + fz * (F.fwd ?? 0) - fx * F.side) : new V(cx - fx * F.back + fz * F.side, root.y + F.y, cz - fz * F.back - fx * F.side);
            sx = sx ? sx.lerp(want, 0.35) : want;
            const look = F.mode === 'profile' ? new V(mx, root.y + (F.aimY ?? 0.7), mz) : new V(cx + dx * (F.aim ?? 0.6), root.y + (F.aimY ?? 0.7), cz + dz * (F.aim ?? 0.6));
            g.camera.position.copy(sx); g.camera.quaternion.setFromRotationMatrix(M.lookAt(sx, look, up));
            g.camera.fov = F.fov ?? 34; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
            g.__film = { cop: +L.toFixed(1), cam: sx.toArray().map((v) => +v.toFixed(1)), car: root.toArray().map((v) => +v.toFixed(1)), phys: [+P.x.toFixed(1), +P.z.toFixed(1)], c: [+c.x.toFixed(1), +(c.y ?? 0).toFixed(1), +c.z.toFixed(1)] };
          } else g.__film = { cop: null };
          draw(now, dt);
        };
      }
      if (!d) g.setPaused(false);   // (a drift shot unpauses only once the virtual clock runs: no real-time frames in between)
    }, { s, src: DRIFT_SRC });
  }
  if (s.onfoot) await page.addStyleTag({ content: (s.onfoot.hide ?? '#hud, .hud, .panel, .toast, #toast, #stick, #actions, #place, #credit, #fade, [data-passport]') + ' { display: none !important; }' });
  // (the promo: `hide` replaces the list, e.g. to keep the street prompt and its toast while the rest of the HUD is off;
  // `hideUi` hides menu parts as well)
  if (!s.hud) await page.addStyleTag({ content: (s.hide ?? '.hud, .tbar, .hud-assists, .toast, .toasts, [class*="toast"], .corner, .touch, .touch-hint, .touch-knob, .touch-rod, .touch-pedals, .asw-knob, .asw-track') + ' { display: none !important; }' });
  if (s.hideUi) await page.addStyleTag({ content: s.hideUi + ' { visibility: hidden !important; }' });
  // (T2 "Heat 5") a shot may bring its own page code: `page`, a function's source, called with the game and the shot once all
  // the rest is set up and before the virtual clock starts. It may take its time, and may wrap window.__tick (shots.mjs T2_PAGE)
  if (s.page) console.error('page', JSON.stringify(await page.evaluate(({ s }) => eval(s.page)(window.__game, s), { s })));
  if (!s.onfoot) await page.evaluate(() => { window.__det(); const g = window.__game; if (g.__trailer && g.paused) g.setPaused(false); });
  // preroll: a few frames so programs compile and streamed tiles land before the first recorded frame (the sim
  // still advances; the warm-up already accounts for it)
  // (S1, S4 and S7's first pass showed the Ultra picture settling in its first ~0.8 s and the chase camera catching up:
  // those shots take a longer preroll, `settle` frames; the cinematic camera's move restarts once it is over)
  const pre = s.onfoot ? 0 : s.settle ?? 6;
  // Diamond Boulevard has no walkStep hook: its own frame loop runs on the virtual clock, the W key held for the walk
  const keyed = s.onfoot && !(await page.evaluate(() => !!window.__onfoot.walkStep));
  if (s.css) await page.addStyleTag({ content: s.css });     // (T3) a panel moved up into the picture's safe area
  if (walk) await page.evaluate(({ src, run, o }) => { window.__det(); window.__onfoot.freeze?.(false); window.__walk = (0, eval)('(' + src + ')')(window.__onfoot, (0, eval)('(' + run + ')'), o); }, { src: WALK_SRC, run: walk, o: s.onfoot });
  else if (keyed) { await page.evaluate(() => window.__det()); if (s.onfoot.stick) await page.keyboard.down('w'); for (let i = 0; i < (s.onfoot.pre ?? 30); i++) await page.evaluate((ms) => window.__tick(ms), MS); }
  else if (s.onfoot) { for (let i = 0; i < 8; i++) { await page.evaluate(() => { const f = window.__onfoot; f.walkStep ? f.walkStep(1, { read: false }) : f.sim(1 / 60); }); await page.waitForTimeout(250); } }
  // (2026-12-23) --at stills of a drive: the drive runs every frame, but only the asked frames and the one before each are drawn
  const sparse = opt('at', '') && !s.onfoot && !s.menu && !s.reveal && !(s.t2?.drawFrom !== undefined), wanted = opt('at', '').split(',').map(Number);
  // Run the entire pre-roll simulation. On CPU renderers, avoid queuing 30
  // unseen Ultra frames before the first readback. Keep four to prime the passes.
  if (unit && half && !sparse) await page.evaluate(pre => {
    const g = window.__game, draw = g.draw.bind(g), tick = window.__tick;
    let index = -pre;
    window.__tick = ms => { const result = tick(ms); ++index; return result; };
    g.draw = (...args) => { if (index >= -4) return draw(...args); };
  }, pre);
  if (sparse) await page.evaluate(({ w, pre }) => { const g = window.__game, d = g.draw.bind(g); let n = -pre; const tick = window.__tick; window.__tick = (ms) => { const r = tick(ms); n++; return r; }; g.draw = (a, b) => { if (n >= -4 && n < 0 || w.includes(n) || w.includes(n + 1)) d(a, b); }; }, { w: wanted, pre });
  if (half) { mark('staged'); await page.setViewportSize({ width: Math.round(W / DPR), height: Math.round(H / DPR) }); await page.waitForTimeout(500); }
  for (let i = 0; i < pre; i++) { await page.evaluate((ms) => window.__tick(ms), MS); if (i < 6) await page.waitForTimeout(300); }
  if (s.cam === 'cinematic' || s.menu) await page.evaluate(({ s }) => { const g = window.__game; g.cineShot = s.cine; g.cineT = 0; }, { s });
  if (!s.onfoot) await page.evaluate(() => { const st = window.__game.__trailer; if (st) { st.rec = true; st.c0 = window.__game.collisions; } window.__rig?.go(); });
  // (T3) `unit: { back, lane, v }`: one patrol car, that many metres behind on the car's own road (the traffic's spawnCop)
  if (s.unit) console.error('unit', JSON.stringify(await page.evaluate((u) => {
    const g = window.__game, t = g.traffic; t.cars = t.cars.filter((c) => !c.cop); t.cops.length = 0;
    const V = g.view(), ok = t.spawnCop(V, u.back, u.lane ?? V.path.laneOf(V.d)), c = t.cops[t.cops.length - 1];
    if (c && u.v != null) c.v = c.v0 = u.v;
    if (c) g.city?.traffic?.pursue?.(c, V.path);          // its driver, from the first step: without one it stops dead (anaheim/LocalTraffic.ts pursue)
    return { ok, cops: t.cops.length, road: V.path.label };
  }, s.unit)));
  // (the update: every recorded frame logs the speed, any new collision and whether the sun's lens flare is drawn)
  if (!s.onfoot) await page.evaluate(() => { const g = window.__game; g.__log = { c0: g.collisions, rows: [] }; });
  const list = RANGE ? Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i) : opt('at', '') ? opt('at', '').split(',').map(Number) : REF ? [Math.floor(frames / 2)] : [...Array(frames).keys()];
  if (unit && !s.onfoot) {
    const negative = await page.evaluate(() => {
      const g = window.__game;
      return { quality: g.settings.quality, car: g.carId, doors: !!g.rv?.doors };
    });
    console.error('negative', negative);
    if (negative.quality !== 'ultra' || (s.garage ? !negative.doors : negative.car !== s.car))
      throw Error('Unexpected preset or vehicle for ' + s.id);
  }
  mark('settled');
  let done = 0; const t0 = Date.now();
  // (T3) the walk's script to its next kept frame. Frames nobody keeps are drawn at a quarter of the size, the last three full
  const full = { width: Math.round(W / DPR), height: Math.round(H / DPR) }, thumb = { width: Math.round(full.width / 4), height: Math.round(full.height / 4) };
  let size = full;
  const sized = async (to) => { if (size !== to) { await page.setViewportSize(to); size = to; await page.waitForTimeout(400); } };   // (the page hears of its new size a moment later and clears the canvas: before the draw, not after it)
  const walkOn = async (want) => {
    for (;;) {
      const r = await page.evaluate(() => window.__walk.next());
      if (r.done) throw new Error(`${s.id}: its run ended before its ${frames} frames did`);
      if (!r.skip) { await sized(want ? full : thumb); await page.evaluate((ms) => window.__walk.tick(ms, true), MS * r.pace); return; }
      for (let i = 0; i < r.skip; i++) { await sized(r.small || (r.skip > 8 && r.skip - i > 3) ? thumb : full); await page.evaluate((ms) => window.__walk.tick(ms, false), MS * r.pace); }
    }
  };
  for (let f = 0; f <= list[list.length - 1]; f++) {
    if (walk) await walkOn(list.includes(f));
    else if (s.onfoot) await page.evaluate(({ o, f }) => {
      // 1/30 s of the venue a frame: the walk hook's own sim steps (the stick held), an optional slow pan, one draw
      const h = window.__onfoot, n = Math.max(1, Math.round((1 / 30) / (o.step ?? 1 / 60)));
      if (o.pan) h.look(o.look[0] + o.pan[0] * f, o.look[1] + (o.pan[1] ?? 0) * f);
      if (o.cam) { const k = f / 59, e = k * k * (3 - 2 * k), m = (a, b) => a + (b - a) * e, c = o.cam; h.camera([m(c.from[0], c.to[0]), m(c.from[1], c.to[1]), m(c.from[2], c.to[2]), ...(c.lookTo ? c.look.map((v, i) => m(v, c.lookTo[i])) : c.look)]); }   // a dolly: the venue's own fixed camera, moved a little each frame
      if (h.walkStep) h.walkStep(n, { read: false, stick: { x: 0, y: o.stick ?? 0 } });
      else window.__tick(1000 / 30);
    }, { o: s.onfoot, f });
    else await page.evaluate(({ ms, f, s, n }) => {
      const g = window.__game;
      g.__frame = f;
      window.__rig?.frame(f);
      if (s.garage && f === s.doorFrame) g.showDoors(true);
      if (s.reveal) g.revealHold(s.revealFrom + (f / n) * ((s.revealTo ?? 6.2) - s.revealFrom));
      if (s.wake) g.car.wakeHold = s.wake.at + f / 30;
      // (the promo: `tap` presses a HUD button with its own click at that frame, as a tap on it does; where it was on
      // screen, in the frame's pixels, goes in capture.json for the cut's touch mark)
      if (s.tap && f === s.tap.at) {
        const el = document.querySelector(s.tap.sel), r = el?.getBoundingClientRect(), k = window.devicePixelRatio;
        g.__tap = el ? { f, sel: s.tap.sel, text: el.innerText.replace(/\s+/g, ' '), box: [r.x * k, r.y * k, r.width * k, r.height * k].map(Math.round) } : { f, sel: s.tap.sel, missing: true };
        el?.click();
      }
      window.__tick(ms);
      if (!s.reveal) g.__log.rows.push({ f, mph: Math.round(Math.abs(g.stats.v) * 2.237), hit: g.collisions - g.__log.c0, gov: g.gov ? [g.gov.level, +g.renderScale?.toFixed(2), !!g.bloom?.enabled, !!g.gtao?.enabled, g.live?.msaa].join('/') : undefined, flare: !!g.env?.flare?.visible, wake: s.wake ? +g.car.wakeHold.toFixed(2) : undefined,
        ...(g.__rigged ? { rig: g.__rigged } : {}), ...(s.promo ? { road: g.path?.label || 'ramp', city: g.inAnaheim, heat: g.pur?.on ? g.pur.heat : undefined, cops: g.pur?.on ? g.traffic.cops.length : undefined, over: g.over || undefined,
          prompt: document.querySelector('.street-prompt')?.innerText.replace(/\s+/g, ' ') || undefined, film: g.__film?.cop } : {}) });
      const st = g.__trailer;
      if (s.drift && st) {
        const p = g.phys, q = g.path;
        let near = 1e9; for (const tc of g.traffic.cars) near = Math.min(near, Math.hypot(tc.x - p.x, tc.z - p.z));
        st.log.push({ a: +p.drift.angle.toFixed(1), wall: +Math.min(p.d - q.wallL, q.wallR - p.d).toFixed(2), near: +near.toFixed(1), v: +p.vx.toFixed(1), hit: g.collisions - st.c0 });
      }
    }, { ms: MS * paceAt(f), f, s, n: frames });
    if (list.includes(f)) {
      if (REF) console.error(f, await page.evaluate(() => JSON.stringify(window.__game?.__film ?? (window.__onfoot?.npcs ? { drawn: window.__onfoot.npcs().filter((n) => n.drawn).length, near: window.__onfoot.npcs().filter((n) => n.dist < 25).map((n) => [n.rep, +n.dist.toFixed(0)]).slice(0, 12), groups: window.__onfoot.groups().map((g) => [g.label, Math.round(g.x), Math.round(g.z), g.members.length, g.seated ? 's' : '-']), pos: window.__onfoot.pos() } : null))));
      // (--probe: why a venue's picture is empty: what lies over the middle, the canvas, the frame read back, the render guard)
      if (process.argv.includes('--probe') && s.onfoot) console.error('probe', f, await page.evaluate(() => { const h = window.__onfoot, c = document.querySelector('canvas'), r = c?.getBoundingClientRect(), n = (e) => e.tagName + '#' + e.id + '.' + e.className;
        const at = (fn) => { try { return fn(); } catch (e) { return String(e); } };
        return JSON.stringify({ over: document.elementsFromPoint(innerWidth / 2, innerHeight / 2).map(n), canvas: r && [r.x, r.y, r.width, r.height, c.width, c.height, getComputedStyle(c).opacity, getComputedStyle(c).visibility], health: at(() => h.renderHealth()), exposure: at(() => h.exposure()), frame: at(() => h.readFrame()) }); }));
      await page.screenshot({ path: path.join(dir, `f${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 93, clip: CLIP });
      done++;
      if (!REF && done % 15 === 0) console.error(`${s.id}: ${done}/${list.length} (${((Date.now() - t0) / done / 1000).toFixed(1)} s/frame)`);
    }
  }
  const st = s.onfoot ? await page.evaluate(() => ({ onfoot: window.__onfoot.stats?.(), pos: window.__onfoot.pos?.(), walk: window.__walk?.report() })) : await page.evaluate(() => {
    const g = window.__game, L = g.__trailer?.log ?? [];
    const drift = L.length ? { peak: Math.max(...L.map((l) => Math.abs(l.a))), minWall: Math.min(...L.map((l) => l.wall)), minTraffic: Math.min(...L.map((l) => l.near)),
      collisions: L[L.length - 1].hit, endAngle: L[L.length - 1].a, trace: L.filter((_, k) => k % 6 === 0).map((l) => `${l.a}/${l.wall}/${l.v}`) } : undefined;
    const R = g.__log?.rows ?? [];
    const log = R.length ? { mph: [Math.min(...R.map((r) => r.mph)), Math.max(...R.map((r) => r.mph))], collisions: R[R.length - 1].hit,
      firstHit: R.find((r) => r.hit > 0)?.f ?? null, flareFrames: R.filter((r) => r.flare).map((r) => r.f), wake: R[0].wake !== undefined ? [R[0].wake, R[R.length - 1].wake] : undefined } : undefined;
    // (the promo: every recorded frame's road, the streets, the heat and the patrol cars, the prompt, and the tap)
    const trace = R.length && R[0].road !== undefined ? R.map(({ f, mph, hit, gov, road, city, heat, cops, over, prompt, film }) => ({ f, mph, hit, gov, road, city, heat, cops, over, prompt, film })) : undefined;
    return { road: g.stats.path, mph: Math.round(Math.abs(g.stats.v) * 2.237), traffic: g.stats.traffic, drift, log, tap: g.__tap, trace };
  });
  if (s.garage) st.open = await page.evaluate(() => window.__game.rv?.doors?.fraction);
  await browser.close();
  if (!REF) writeFileSync(path.join(dir, RANGE && RANGE[1] < frames - 1 ? `capture-${RANGE[0]}.json` : 'capture.json'), JSON.stringify({ shot: s.id, seed: s.seed, frames: done, size: `${W}x${H}`, dpr: DPR, clip: shot.clip, ...st, errors }, null, 1));
  if (unit && s.onfoot && (st.onfoot?.quality !== 'ultra' || st.walk?.frames !== list.at(-1) + 1))
    throw Error('Unexpected preset or incomplete walk on ' + s.id);
  if (unit && errors.length) throw Error('Page errors in ' + s.id + ': ' + JSON.stringify(errors));
  if (unit === 'heat' && !REF && st.trace?.length >= 2) {
    const { checkHeatTrace } = await import('./v2-heat.mjs');
    console.error('metres', checkHeatTrace({ shot: s.id, trace: st.trace, errors }));
  }
  if (s.garage && list.at(-1) === frames - 1 && st.open !== 1) throw Error('Doors did not reach full travel');
  const { trace, ...brief } = st;
  return { dir, frames: done, ...brief, errors };
}

const res = [await run(null, shot.twin ? path.join(OUT, shot.id, 'ultra') : path.join(OUT, shot.id))];
if (shot.twin) res.push(await run(shot.twin, path.join(OUT, shot.id, 'retro')));
console.log(JSON.stringify({ shot: shot.id, expectFrames: frames, ref: REF, res }, null, 1));
