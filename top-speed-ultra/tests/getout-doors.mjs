// node tests/getout-doors.mjs [dist/top-speed-ultra.html] [--car=rossini-gt] [--tag=after] [--out=dir] [--measure]
// Park, Get out, a few steps and Drive on at both Anaheim venues on a 390 x 844 phone, recorded tick by tick
// (owner, 2026-12-21: "make sure the animations when getting out the car and parking is super smooth and butterfly
// doors work accordingly"). For every browser tick it logs which renderer is on screen, the camera in the car's own
// frame (both scenes share it: the walking page's origin offset is read from its door), the field of view, the
// driver's door (Game.carDoor / __onfoot.carDoor) and the frame callbacks' script time; it writes one contact sheet per
// venue (four rows of 12 evenly spaced frames: Park, Get out, steps, Drive on) and a JSON log.
//
// Options (repair round, 2026-12-21): --third (the walk in third person: the character beside the door), --chase (Get
// out from the chase camera), --reduced (prefers-reduced-motion), --kit (the Ultra butterfly_doors item equipped),
// --vespera (the OC Vespera body on the Tempesta), --halo (the OC Halo, owned and worn, driving as the Vela E, or as
// the Rossini GT with --car=rossini-gt for a player who has not earned that one; a build with its switch on; it must be down on its skids at the swap both ways and lift once you are in), --neighbour (a car parked close on the driver's side, on foot),
// --pair (the swap's two pictures and their difference, as a PNG),
// --venues=lot57 (one venue), --tight (with --measure: a car 0.4 m off for the whole visit, for its pictures), --stills (the two pictures of the swap at full size, side by side: drive | walk),
// --trace (each drawn frame of Drive on: side, clock, the camera in the car's frame, into the JSON log).
//
// --time=sunrise|day|sunset|night|live: the time of day (day). --who=luna|chad (2026-12-23) plays the same as that character, and checks that is who is driving.
//
// Checks (skipped with --measure, which only records, for a build without the door hooks):
//   - the door goes 0 -> open -> 0 across the get-out and again across the drive-on (both door types);
//   - a butterfly car's door turns on the upward hinge (its leaf rises), an ordinary car's swings flat (it does not);
//   - the camera's speed in game time (each drawn frame's motion over the game seconds it stood for, the clocks' own
//     cap of 1/16 s): at most CAM_MS metres a second, CAM_DPS degrees a second and FOV_DPS degrees of field of view a
//     second during either transition (in the car's frame, across the scene swap). The before build (332358f74) fails
//     CAM_DPS (373 degrees a second on Drive on, 313 on Get out at the stoppage); its 3.2 m/s passes CAM_MS, which only
//     guards against a pop (the path's length is unchanged);
//   - no frame looks straight down: the eye at most DOWN_DEG below level in the car's frame during either transition;
//   - the swap itself: under SWAP_M metres, SWAP_DEG degrees and SWAP_FOV degrees of field of view between the last
//     drive frame and the first walking frame, and the picture's mean brightness steps at most SWAP_LUMA;
//   - a brightness floor on every sampled frame of Get out and Drive on, against the step's own two ends (the seat view
//     and the walking view): mean luma no more than LUMA_DIP under the darker end and never under LUMA_MIN, and the
//     share of near-black pixels (under 28) no more than DARK_RISE over the darker end. (Measured against the ends
//     because a car with a black cabin is 30 to 36% near-black in its own seat view, before anything moves.) The
//     before build's near-black frames (31 mean, 45% near-black) fail it;
//   - no veil over the step (on Retro too since 2026-12-28), and on HD and Ultra the ground at the swap near its own brightness (VEIL, GROUND_LIFT);
//   - the step's length in game seconds (STEP_MAX each way), the door's own times (the butterfly 0.9 s up, 0.7 s down;
//     a swing door 0.5 s, 0.45 s; DOOR_TOL either way) and that the door is at least half open before the eye leaves
//     the seat;
//   - Park from a roll (about 1.9 m/s): the body's nose dips a visible PITCH_MIN at least and its pitch changes at most
//     PITCH_DPS radians a second (continuous; the car itself stays where Park was tapped, as anaheim-park asserts);
//   - every body and both kinds (Game.doorCheckAll): no leaf or carried-mirror sample inside the body, no dense leaf
//     sample (1.5 cm) inside the mirror's housing or on its stalk over the travel, and the leaf at least SPAWN_CLEAR
//     from a person standing at the walking pages' spawn point; the page's own spawn checked the same way;
//   - the game's sound stays suspended while the walk holds it (the latch plays on its own context);
//   - no loading screen, veil or fade on any tick; each tick's frame callbacks within SCRIPT_MS. (That one is a time on the
//     clock, and another test beside this one stretches it: 308 and 521 ms on a machine with ten jobs on four cores. When it is
//     the only thing that failed, the whole test runs again from a fresh browser, twice at most. A stall of the game's own is
//     there every time, so it fails all three; one that comes and goes ends in FLAKY, never in a plain PASS, with each run's longest tick.)
// The display gap between ticks is reported, not asserted (the software renderer's raster inflates it).
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';

const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.split('=')[1] ?? d;
const car = arg('car', process.argv.includes('--vespera') ? 'rossini-corsa' : process.argv.includes('--halo') ? 'vela-e' : 'rossini-gt') /* (the Vespera body goes on the Tempesta: ultra/vespera.ts DONOR) */, tag = arg('tag', 'after'), measure = process.argv.includes('--measure'), closeups = process.argv.includes('--closeups');
const flag = (k) => process.argv.includes('--' + k);
// (--quality=ultra: the realistic look; the phones' Retro Low otherwise)
const quality = arg('quality', 'low'), style = quality === 'low' ? 'retro' : 'standard';
// (--time=sunset, 2026-12-28: the time of day it is driven at)
const time = process.argv.includes('--night') ? 'night' : arg('time', 'day');
const third = flag('third'), chase = flag('chase'), reduced = flag('reduced'), kit = flag('kit'), vespera = flag('vespera'), halo = flag('halo'), neighbour = flag('neighbour');
const variant = [third && 'third', chase && 'chase', reduced && 'reduced', kit && 'kit', vespera && 'vespera', halo && 'halo', neighbour && 'neighbour'].filter(Boolean).join('-');
const name = `${tag}-${car}${variant ? '-' + variant : ''}${time === 'day' ? '' : '-' + time}`;
const butterflyCar = car === 'rossini-scarlatta' || car === 'oc-hyper' || kit || vespera;
const out = arg('out', 'control/anim/getout-2026-12-21');
const only = arg('venues', 'lot57,stoppage').split(',');
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html';
// thresholds, per frame at 60 fps (each drawn frame's motion scaled by 1/60 s over the time it stood for, capped as the
// game's clocks are at 1/16 s): 0.08 m (4.8 m/s), 6 degrees (360 degrees/s) and 1.5 degrees of field of view; a cut
// or a pop is a move with no time behind it and lands far over these
// (repair round: limits in game time, tight enough that the before build fails; the old per-frame numbers are logged)
// (--chase, 2026-12-22: the camera starts 6 to 7 m behind the car, not in the seat, so an eye's 3.5 m/s and 1.8 s cannot
// both hold; it comes round to the door as a crane does, under 9 m/s and 2.4 s. The turn, the swap, the brightness and
// the door's own times keep their limits)
const CAM_MS = chase ? 9 : 3.5, CAM_DPS = 240, FOV_DPS = 30, SCRIPT_MS = 250;
// (SWAP_DIFF, 2026-12-22, a reviewer's finding: the two scenes changed their trees, skyline, wall and road in one frame
// at the swap, and the test only compared the frames' mean brightness. The last drive picture and the first walking one,
// held at the same pose, compared pixel by pixel (mean absolute difference, 0..255): the build before this check
// measures 12.8 to 16.8 held, up to 25 on Drive on)
const SWAP_DIFF = 9, CHASE_NEAR = 2;
// (2026-12-27, the realistic look only: --quality=high or ultra) the step lets the eye adapt, but it may not draw a veil: in every
// frame of the car's own side (on foot the view may hold nothing but sunlit asphalt) the darkest twentieth of the picture stays within VEIL of the lighter of the step's two ends (0..255; the build before this
// check, v119-rc 26b27b4bc, lifts it to about 90), and at the swap the ground beside the car is at most GROUND_LIFT brighter than
// the same frame drawn without the lift
const VEIL = 25, VEIL_RETRO = 70, GROUND_LIFT = 0.3;
const SWAP_M = 0.05, SWAP_DEG = 2, SWAP_FOV = 1, SWAP_LUMA = 15, LUMA_MIN = 40 /* (by night too: a night seat can be 26 before anything moves, so a night run can be red on every version. Lowering it for the night is the owner's to decide) */, LUMA_DIP = 15, DARK_RISE = 0.12;
// besides that floor, against each frame's own neighbours: no frame (nor DARK_RUN in a row) more than DARK_DROP under both the
// frame before and the frame after, none with a mean under TRUE_BLACK or over BLOWN. --night: the visit after dark. --bare: the held picture of the swap (StepHold.ts) off, so the two scenes themselves are measured against the same limits. --plant: one
// black frame and one 20 % darker one put into Get out by hand, to see that both are named
const DARK_DROP = 0.15, DARK_RUN = 2, TRUE_BLACK = 12, BLOWN = 190, SLOW_DIP = 0.5;   // (SLOW_DIP: the darkest frame at least this share of the median of all of them)
// (--third: the camera ends 2.4 m behind you, so at the same 3.5 m/s the step needs longer)
const DOWN_DEG = 35, STEP_MAX = chase || third ? 2.4 : 1.8, DOOR_TOL = 0.15, PITCH_MIN = 0.008, PITCH_DPS = 0.2, SPAWN_CLEAR = 0.35;
const DOOR_T = { butterfly: { open: 0.9, close: 0.7 }, swing: { open: 0.5, close: 0.45 } };
mkdirSync(out, { recursive: true });

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let again = 0;
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: reduced ? 'reduce' : 'no-preference' });
page.setDefaultTimeout(1500000);
const errors = [], shaderErrors = [];   // (a program that does not compile draws its part as nothing: the OC Hypercar's paint on foot, 2026-12-22)
page.on('pageerror', (e) => { errors.push(e.message); console.log('  page error:', e.message); });
page.on('console', (m) => { if (m.type() !== 'error') return; if (/Shader Error|WebGLProgram/.test(m.text())) shaderErrors.push(m.text().match(/ERROR: [^\n]*/)?.[0] ?? m.text().slice(0, 160)); console.log('  console error:', m.text().slice(0, 300)); });
const who = arg('who', '');
await page.addInitScript(({ car, kit, vespera, halo, quality, style, who, time }) => {
  if (kit || vespera || halo || who === 'luna') localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({
    // (a whole test ledger: ultra/wallet.ts refuses a partial one, and then nothing is equipped)
    version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [],
    epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [],
    owned: [...(kit ? ['butterfly_doors'] : vespera ? ['oc_vespera'] : halo ? ['oc_halo'] : []), ...(who === 'luna' ? ['luna'] : [])], equipped: kit ? { doors: 'butterfly_doors' } : vespera ? { body: 'oc_vespera' } : halo ? { body: 'oc_halo' } : {} }));
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality, style, adaptive: false, qualityChosen: true, owner: true,
    start: 'Anaheim: Harbor Blvd', density: 'moderate', time, weather: 'clear',
    ...(who ? { v: 9, character: who, packTest: true, presentation: who === 'chad' ? 'm' : 'f' } : {}) }));
  // (the Vespera body needs its donor car earned: ultra/atelier.ts fitted)
  if (vespera || halo) localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: [...new Set(['rossini-gt', car])], car }));
  localStorage.setItem('tsu.ownerCar', car);
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  const raf = requestAnimationFrame.bind(window);
  const W = 130, H = 281;
  // the change at the swap: the whole frame's mean (SWAP_DIFF), and two it dilutes with plain asphalt (2026-12-23, a
  // reviewer's finding), reported only: the top 15% of the frame, and the most changed of 10 x 10 tiles (its column, row)
  const heldDiff = (a, b, f) => {
    const tile = new Float64Array(100), n = new Float64Array(100); let all = 0, top = 0, topN = 0;
    for (let y = 0, j = 0; y < H; y++) for (let x = 0; x < W; x++, j += 4) {
      const d = (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2])) / 3, k = Math.floor(y * 10 / H) * 10 + Math.floor(x * 10 / W);
      all += d; tile[k] += d; n[k]++; if (y < H * 0.15) { top += d; topN++; }
    }
    let w = 0; for (let k = 1; k < 100; k++) if (tile[k] / n[k] > tile[w] / n[w]) w = k;
    // (the car's half of the frame, its mean colour in each: a silver wing turned black, or a white door olive, reads here)
    const half = (d) => { const c = [0, 0, 0]; let m = 0; for (let y = 0; y < H * 0.55; y++) for (let x = 0; x < W; x++, m++) { const j = (y * W + x) * 4; c[0] += d[j]; c[1] += d[j + 1]; c[2] += d[j + 2]; } return c.map((v) => Math.round(v / m)); };
    f.local = { car: [half(a), half(b)], top: +(top / topN).toFixed(1), tile: +(tile[w] / n[w]).toFixed(1), at: [w % 10, Math.floor(w / 10)] };
    return all / (W * H);
  };
  window.requestAnimationFrame = (cb) => raf((t) => {
    const g0 = window.__game?.frames, w0 = window.__onfoot?.frames;
    const s0 = performance.now();
    cb(t);
    const rec = window.rec;
    const script = performance.now() - s0 - (rec?.own ?? 0); if (rec) rec.own = 0;
    if (!rec?.on) return;
    let f = rec.ticks.at(-1);
    if (f?.t !== t) {
      f = { t, script: 0 }; rec.ticks.push(f);
      // what is on screen this tick, read after all of this tick's callbacks have run (a later callback of the same
      // tick adds to the script time and replaces the sample)
    }
    f.script += script; (f.parts ??= []).push(+script.toFixed(1));   // (each callback's own share: the drive's, the page's)
    const g = window.__game, o = window.__onfoot;
    if (g.frames === g0 && o?.frames === w0) return;   // (nothing drawn by this callback)
    const foot = document.getElementById('view');
    const live = !!foot && foot.getBoundingClientRect().width > 0 && getComputedStyle(foot).visibility !== 'hidden' && !foot.closest('[hidden]');
    f.side = live ? 'walk' : 'drive';
    const cam = live ? window.__walkCam : g.camera;
    const root = g.car.root;
    if (cam) {
      const off = live ? rec.offset : null;
      if (!live || off) {
        const T = g.three;
        const p = new T.Vector3().copy(cam.position);
        // the drive scene draws round its own origin (root = game position - origin); the walking page round the
        // venue's (local + offset = game position, ground at 0): both into the car's frame
        if (live) { p.x += off.x - g.phys.x; p.z += off.z - g.phys.z; }
        else p.sub(root.position);
        p.applyQuaternion(root.quaternion.clone().invert());
        const q = root.quaternion.clone().invert().multiply(cam.quaternion);
        f.cam = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, cam.fov];
      }
    }
    f.hover = live ? null : g.hoverState?.()?.up ?? null;
    f.phase = g.venue()?.phase ?? null;
    f.progress = g.crossing?.progress ?? null;
    f.door = live ? o?.carDoor?.() ?? null : g.carDoor?.() ?? null;
    f.cross = g.crossState?.() ?? null;
    f.speed = g.phys.vx; f.yaw = root.rotation.y; f.home = g.chaseHome?.t ?? null;
    f.body = [root.position.x, root.position.y, root.position.z, g.car.body.position.y, g.car.body.rotation.x];
    f.avatar = live && o?.avatarShown ? o.avatarShown() : null;
    const covered = [...document.querySelectorAll('[data-arrival],#loading,.loading-screen,.loadbar,[data-vv-title],[data-veil]')].some((n) => {
      if (!n.getClientRects().length) return false;
      for (let e = n; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none' || +c.opacity <= 0) return false; }
      return true;
    });
    let faded = false; const cv = live ? foot : g.renderer.domElement;
    for (let e = cv; e && !faded; e = e.parentElement) faded = +getComputedStyle(e).opacity < 1;
    f.covered = covered || faded;
    if (cv && rec.pixels) {
      // the drive's own picture at the swap pose, kept for the held comparison (it is drawn there and covered by the
      // walking page inside one tick)
      if (g.crossing && !g.crossing.returning && g.crossing.progress >= 0.54 - 1e-6 && g.frames !== g0 && !rec.swapDone) {
        rec.hx ??= Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true });
        rec.hx.drawImage(g.renderer.domElement, 0, 0, W, H); rec.heldDrive = rec.hx.getImageData(0, 0, W, H).data;
        // (before the ground's own redraw below, which has none of the car's light: the still showed a black car)
        if (rec.stills) { rec.big = Object.assign(document.createElement('canvas'), { width: 790, height: 844 }); rec.big.getContext('2d').drawImage(g.renderer.domElement, 0, 0, 390, 844); }
        if (!rec.ground && g.composer && g.stepLift) {
          // (the lower left of the frame there is the asphalt beside the car; the same frame once more with the step's lift at nothing)
          const patch = (d) => { let s = 0, n = 0; for (let y = Math.round(H * 0.6); y < H * 0.95; y++) for (let x = Math.round(W * 0.05); x < W * 0.35; x++, n++) { const j = (y * W + x) * 4; s += (d[j] + d[j + 1] + d[j + 2]) / 3; } return +(s / n).toFixed(1); };
          const again = () => { g.composer.render(0); if (g.composer.readBuffer !== g.composer.renderTarget1) g.composer.swapBuffers(); }, v = g.stepLift.value, lift = v.clone();
          v.set(0, 0); again(); const c = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d'); c.drawImage(g.renderer.domElement, 0, 0, W, H);
          rec.ground = f.ground = [patch(rec.heldDrive), patch(c.getImageData(0, 0, W, H).data)]; v.copy(lift); again();
        }
      }
      rec.ctx ??= Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true });
      rec.ctx.drawImage(cv, 0, 0, W, H);
      // (the look at the ground just drew the frame twice more, without the game's own light for the step: this tick's picture is the game's)
      if (f.ground && cv === g.renderer.domElement) rec.ctx.putImageData(new ImageData(new Uint8ClampedArray(rec.heldDrive), W, H), 0, 0);
      f.px = rec.ctx.getImageData(0, 0, W, H);
      const a = rec.last?.data, b = f.px.data;
      if (rec.plant && live && f.progress === 1) { const k = { 3: 0, 7: 0.8 }[++rec.planted]; if (k !== undefined) for (let j = 0; j < b.length; j++) if (j % 4 < 3) b[j] *= k; }
      if (a) { let d = 0; for (let j = 0; j < b.length; j += 4) d += Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]); f.diff = d / (3 * b.length / 4); }
      { let y = 0, dark = 0; for (let j = 0; j < b.length; j += 4) { const v = (b[j] + b[j + 1] + b[j + 2]) / 3; y += v; if (v < 28) dark++; } f.luma = y / (b.length / 4); f.dark = dark / (b.length / 4);
        const tone = new Uint32Array(256); for (let j = 0; j < b.length; j += 4) tone[Math.round((b[j] + b[j + 1] + b[j + 2]) / 3)]++;
        let n = 0, k = 0; while (k < 255 && (n += tone[k]) < b.length / 80) k++; f.black = k; }
      if (live && rec.heldDrive && !rec.swapDone) { const a = rec.heldDrive, b = f.px.data; f.held = heldDiff(a, b, f); rec.swapDone = true; window.__swapPair = [a, b];
        if (rec.big) rec.big.getContext('2d').drawImage(cv, 400, 0, 390, 844); }
      if (!live && rec.backHeld === 1) { const a = rec.heldWalk, b = f.px.data; if (a) { f.held = heldDiff(a, b, f); } rec.backHeld = 2; }   // (Drive on: its first drive frame is drawn at the walk's last pose, below)
      rec.last = f.px;
    }
  });
}, { car, kit, vespera, halo, quality, style, who, time });

const deg = (r) => (r * 180) / Math.PI;
const gameDt = (ms) => Math.min(1 / 16, Math.max(1 / 144, ms / 1000));
// the game seconds a drawn frame moved the step by: the step's own clock where both frames are on one side of the swap
// (2026-12-22: the wall time between two frames is the next step's, not this one's, so when the software renderer's
// frames alternate long and short a steady 200 degrees/s read as 330), else the wall time as the clocks cap it
const stepDt = (a, b) => { const e = a.cross && b.cross && a.side === b.side && a.cross.returning === b.cross.returning ? b.cross.elapsed - a.cross.elapsed : 0; return e > 1e-3 ? e : gameDt(b.t - a.t); };
function analyse(ticks) {
  const drawn = ticks.filter((f) => f.cam);
  let jump = 0, turn = 0, fov = 0, at = null, ms = 0, dps = 0, fps = 0, dpsAt = null;
  // per drawn frame, over the game seconds it stood for (the game's and the pages' clocks step at most 1/16 s a frame:
  // CabinStep's clock, the rigs' own caps), so a slow software frame is judged by the motion the game gave it; a cut
  // or a pop is a move with no time behind it and lands far over the limits. (jump/turn/fov: the same per 60 fps frame)
  let raw = 0;
  for (let i = 1; i < drawn.length; i++) {
    const a = drawn[i - 1].cam, b = drawn[i].cam;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const dot = Math.min(1, Math.abs(a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6]));
    const ang = deg(2 * Math.acos(dot)), df = Math.abs(b[7] - a[7]);
    const dt = stepDt(drawn[i - 1], drawn[i]), k = (1 / 60) / dt;
    raw = Math.max(raw, d);
    if (d / dt > ms) { ms = d / dt; at = { i, side: drawn[i].side, swap: drawn[i].side !== drawn[i - 1].side, metres: +d.toFixed(3), progress: drawn[i].progress }; }
    if (ang / dt > dps) dpsAt = { i, side: drawn[i].side, progress: drawn[i].progress, door: drawn[i].door?.amount ?? null };
    dps = Math.max(dps, ang / dt); fps = Math.max(fps, df / dt);
    jump = Math.max(jump, d * k); turn = Math.max(turn, ang * k); fov = Math.max(fov, df * k);
  }
  const swapAt = drawn.findIndex((f, i) => i && f.side !== drawn[i - 1].side);
  let swap = null;
  if (swapAt > 0) {
    const A = drawn[swapAt - 1], B = drawn[swapAt], a = A.cam, b = B.cam;
    const dot = Math.min(1, Math.abs(a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6]));
    // the jump is what the path does not explain (2026-12-22): the eye goes through the swap at its walking speed, about
    // 1.6 m/s, so the first walking frame stands a frame's own motion on from the last drive frame (0.1 m at the
    // clocks' 1/16 s; the old reading passed only because the eye all but stopped there). Taken off it: the mean of
    // the velocities just before and just after the swap, over the frame. A cut or an offset between the scenes stays
    const Z = drawn[swapAt - 2], C = drawn[swapAt + 1], dt = gameDt(B.t - A.t);
    const vel = (p, q, k) => p && q && p.side === q.side ? (q.cam[k] - p.cam[k]) / stepDt(p, q) : null;
    const left = [0, 1, 2, 7].map((k) => { const u = vel(Z, A, k), v = vel(B, C, k), m = u === null ? v ?? 0 : v === null ? u : (u + v) / 2, full = b[k] - a[k]; return Math.sign(full) * Math.max(0, Math.abs(full) - Math.max(0, m * dt * Math.sign(full))); });
    swap = { metres: +Math.hypot(left[0], left[1], left[2]).toFixed(3), moved: +Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]).toFixed(3), degrees: +deg(2 * Math.acos(dot)).toFixed(2), fov: +Math.abs(left[3]).toFixed(2), fovMoved: +Math.abs(b[7] - a[7]).toFixed(2),
      luma: A.luma !== undefined && B.luma !== undefined ? +Math.abs(B.luma - A.luma).toFixed(1) : null, diff: B.diff !== undefined ? +B.diff.toFixed(1) : null, held: B.held !== undefined ? +B.held.toFixed(1) : null, ...B.local };
  }
  // (2026-12-28) what is seen after it: each picture against the one before over 0.3 s of the step, and the same just before it
  // (the first picture of the new scene is the old one's, held over it: that alone proves nothing)
  if (swap) { const T = (f) => f.cross?.elapsed ?? 0, at = T(drawn[swapAt]), near = (from, to) => drawn.slice(1).filter((f) => f.diff !== undefined && f.cross && T(f) - at >= from && T(f) - at <= to).map((f) => +f.diff.toFixed(1)); swap.after = near(-1e-6, 0.3); swap.before = near(-0.3, -1e-6); }
  // the picture's own change from tick to tick (mean absolute difference, 0..255), largest and median; brightness
  const diffs = ticks.filter((f) => f.diff !== undefined).map((f) => f.diff);
  const sorted = [...diffs].sort((x, y) => x - y);
  const lit = ticks.filter((f) => f.luma !== undefined);
  const gaps = ticks.slice(1).map((f, i) => f.t - ticks[i].t);
  const doors = ticks.map((f) => f.door?.amount ?? null).filter((v) => v !== null);
  // the door's own times, in game seconds: from its first tick off its rest to its first tick at the far end
  const doorTime = (from, to, page = false) => {
    let t = 0, on = false, done = null;
    for (let i = 1; i < ticks.length && done === null; i++) {
      const v = ticks[i].door?.amount, p = ticks[i - 1].door?.amount;
      if (v == null || p == null) continue;
      if (!on && (from === 0 ? p < 0.005 && v > 0.005 : p > 0.995 && v < 0.995)) on = true;
      // (page: on foot, by the page's own door clock, car-door-walk.ts: the wall time of a software frame is not the door's)
      const own = page && ticks[i].door?.clock !== undefined && ticks[i - 1].door?.clock !== undefined ? ticks[i].door.clock - ticks[i - 1].door.clock : null;
      if (on) { t += own ?? gameDt(ticks[i].t - ticks[i - 1].t); if (from === 0 ? v >= 0.995 : v <= 0.005) done = +t.toFixed(3); }
    }
    return done;
  };
  // where the door stood when the eye first left the seat (more than 2 cm from the first drawn frame)
  const c0 = drawn[0]?.cam, leave = c0 && drawn.find((f) => Math.hypot(f.cam[0] - c0[0], f.cam[1] - c0[1], f.cam[2] - c0[2]) > 0.02);
  const elapsed = Math.max(0, ...ticks.map((f) => (f.cross && f.cross.progress > 0 && f.cross.progress < 1) || f.cross?.returning ? f.cross.elapsed : 0));
  return {
    ticks: ticks.length, drawn: drawn.length, seconds: +((ticks.at(-1)?.t - ticks[0]?.t) / 1000 || 0).toFixed(3),
    drive: ticks.filter((f) => f.side === 'drive').length, walk: ticks.filter((f) => f.side === 'walk').length,
    // how far down the eye looks at most, in the car's frame (no frame looking straight down: owner-refs/briefs/prize-cars-2026-12-21.md build 1 item 6)
    down: +Math.max(...drawn.map((f) => deg(Math.asin(Math.max(-1, Math.min(1, 2 * (f.cam[4] * f.cam[5] - f.cam[3] * f.cam[6]))))))).toFixed(1),
    camMs: +ms.toFixed(2), camDps: +dps.toFixed(1), fovDps: +fps.toFixed(1), camAt: at, dpsAt,
    // each sampled frame: side, progress, mean luma, near-black share
    lumaTrack: lit.map((f) => [f.side[0], f.progress == null ? null : +f.progress.toFixed(2), +f.luma.toFixed(0), +f.dark.toFixed(2)]),
    meanTrack: lit.map((f) => [f.side, f.progress == null ? null : +f.progress.toFixed(2), +f.luma.toFixed(1)]),
    camJump: +jump.toFixed(3), camJumpRaw: +raw.toFixed(3), camTurn: +turn.toFixed(2), fovStep: +fov.toFixed(2), swap,
    picDiffMax: +(sorted.at(-1) ?? 0).toFixed(1), picDiffMedian: +(sorted[sorted.length >> 1] ?? 0).toFixed(1),
    lumaMin: lit.length ? +Math.min(...lit.map((f) => f.luma)).toFixed(1) : null, darkMax: lit.length ? +Math.max(...lit.map((f) => f.dark)).toFixed(3) : null,
    blackTrack: lit.filter((f) => f.side === 'drive').map((f) => f.black), ground: ticks.find((f) => f.ground)?.ground ?? null,
    lumaMinAt: lit.length ? (() => { const f = lit.reduce((m, f) => (f.luma < m.luma ? f : m)); return { side: f.side, progress: f.progress, door: f.door?.amount ?? null }; })() : null,
    stepSeconds: +elapsed.toFixed(3), doorOpenS: doorTime(0, 1), doorCloseS: doorTime(1, 0), walkOpenS: doorTime(0, 1, true), walkCloseS: doorTime(1, 0, true), doorAtLeave: leave?.door?.amount ?? null,
    // (--chase) where the door stood when the camera first came within CHASE_NEAR of the doorway (the car's frame)
    doorAtNear: ticks.find((f) => f.side === 'drive' && f.cam && Math.hypot(f.cam[0] + 1, f.cam[1] - 0.9, f.cam[2]) < CHASE_NEAR)?.door?.amount ?? null,
    maxScript: +Math.max(0, ...ticks.map((f) => f.script)).toFixed(1),
    maxScriptAt: (() => { let b = null; ticks.forEach((f, i) => { if (!b || f.script > b.ms) b = { i, ms: +f.script.toFixed(1), side: f.side ?? null, progress: f.progress, prevSide: ticks[i - 1]?.side ?? null, parts: f.parts }; }); return b; })(), maxGap: +Math.max(0, ...gaps).toFixed(1),
    medianGap: +([...gaps].sort((x, y) => x - y)[gaps.length >> 1] ?? 0).toFixed(1),
    covered: ticks.filter((f) => f.covered).length,
    doorMax: doors.length ? +Math.max(...doors).toFixed(3) : null, doorFirst: doors[0] ?? null, doorLast: doors.at(-1) ?? null,
    doorKind: ticks.find((f) => f.door)?.door.kind ?? null, doorRise: ticks.reduce((m, f) => Math.max(m, f.door?.rise ?? 0), 0),
  };
}

async function record(name, fn, pixels = true, seatRow = null) {
  await page.evaluate((pixels) => { window.rec.ticks = []; window.rec.pixels = pixels; window.rec.on = true; window.rec.last = null; }, pixels);
  await fn();
  // the 12 frames for the sheet stay in the page (window.sheetRows); only the numbers come back. seatRow: a second row
  // of the drive side's frames up to progress 0.3 (the door seen opening from the seat, or closing as you sit down)
  return page.evaluate(({ name, seatRow }) => {
    const r = window.rec; r.on = false; const t = r.ticks; r.ticks = [];
    const pick = (fr) => { const N = 12, keep = []; for (let i = 0; i < N && fr.length; i++) keep.push(fr[Math.round((i * (fr.length - 1)) / (N - 1))]); return keep.map((f) => ({ px: f.px, side: f.side, progress: f.progress, door: f.door })); };
    (window.sheetRows ??= []).push({ name, frames: pick(t.filter((f) => f.px)) });
    if (seatRow) window.sheetRows.push({ name: seatRow, frames: pick(t.filter((f) => f.px && f.side === 'drive' && (f.progress ?? 0) <= 0.3)) });
    return t.map(({ px, ...f }) => f);
  }, { name, seatRow });
}

// four rows of 12 frames, put together in the page from the frames record() kept
async function sheet(file) {
  const jpeg = await page.evaluate(() => {
    const rows = window.sheetRows; window.sheetRows = [];
    const W = 130, H = 281, N = 12, label = 18;   // (rows: Park, Get out, its seat view, steps, Drive on, its seat view)
    const c = document.createElement('canvas'); c.width = W * N; c.height = rows.length * (H + label);
    const x = c.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, c.width, c.height);
    rows.forEach((r, ri) => {
      const y0 = ri * (H + label);
      x.fillStyle = '#e8eef5'; x.font = '13px sans-serif'; x.fillText(r.name, 4, y0 + 13);
      r.frames.forEach((f, i) => {
        x.putImageData(f.px, i * W, y0 + label);
        x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(i * W, y0 + label + H - 14, W, 14);
        x.fillStyle = '#fff'; x.font = '10px sans-serif';
        x.fillText(`${f.side?.[0] ?? '?'} ${f.progress != null ? 'p' + f.progress.toFixed(2) : ''} ${f.door ? 'd' + f.door.amount.toFixed(2) : ''}`, i * W + 3, y0 + label + H - 3);
      });
    });
    return c.toDataURL('image/jpeg', 0.82).split(',')[1];
  });
  writeFileSync(file, Buffer.from(jpeg, 'base64'));
}

const log = { car, tag, variant, html, at: new Date().toISOString(), thresholds: { CAM_MS, CAM_DPS, FOV_DPS, SCRIPT_MS, SWAP_M, SWAP_DEG, SWAP_FOV, SWAP_LUMA, SWAP_DIFF, CHASE_NEAR, LUMA_MIN, LUMA_DIP, DARK_RISE, STEP_MAX, DOOR_TOL, PITCH_MIN, PITCH_DPS, SPAWN_CLEAR }, venues: {} };
async function visit(id, link, s, lane) {
  console.log('Visiting', id, car);
  await page.evaluate(async ({ link, s, lane }) => {
    const g = window.__game;
    await g.warmIdle();
    g.setCam('cockpit'); g.camBlend = 1;
    g.traffic.reseed(7);
    g.placeCar(g.city.graph.links[link].path(), s, lane, 3);
    g.stream(300);
    g.fastForward(.55, { steer: .22 });
    g.input.clear(); g.stream(300);
    // (repair round) Park from a roll, as a player taps it: just under the prompt's 2 m/s
    for (let i = 0; i < 40 && g.phys.vx > 1.95; i++) g.fastForward(.02, { brake: 1 });
    g.input.clear();
    if (!g.localVenue()) throw Error('Approach outside the venue prompt');
    window.rec = window.rec ?? { ticks: [], on: false };
  }, { link, s, lane });
  await page.waitForSelector('.venue-prompt:not(.street-prompt)');
  // 1. Park: from the tap until the car has settled (1.2 s of game time and at least 8 drawn ticks)
  // (repair round) Park from a roll: the car brought to about 1.9 m/s and the prompt tapped in the same task, so the
  // slow software frames between the approach and the tap cannot coast it to a crawl (a real tap's click handler)
  let parkSpeed = 0;
  const park = await record(`Park · ${car}${variant ? ' · ' + variant : ''} · ${id} · ${tag}`, async () => {
    parkSpeed = await page.evaluate(() => {
      const g = window.__game;
      for (let i = 0; i < 60 && g.phys.vx < 1.85; i++) g.fastForward(.02, { throttle: .5 });
      for (let i = 0; i < 60 && g.phys.vx > 1.95; i++) g.fastForward(.02, { brake: .5 });
      g.input.clear();
      const v = g.phys.vx;
      document.querySelector('.venue-prompt:not(.street-prompt)').click();
      return v;
    });
    await page.waitForSelector('.venue-park .getout');
    await page.evaluate(async () => { const t0 = performance.now(); let n = 0; while (performance.now() - t0 < 1500 || n < 10) { await new Promise(requestAnimationFrame); n++; } });
  });
  // the walk builds ahead while parked (Game.stageVenue): wait as a player would, then wrap the crossing's walk() to
  // read the walking page's camera and its door point (local) for the origin offset
  await page.waitForFunction(() => window.__onfoot, null, { timeout: +(process.env.ONFOOT_WAIT ?? 900000), polling: 2000 }).catch(async (e) => {
    console.log('  no walking page:', JSON.stringify(await page.evaluate(() => ({ venue: window.__game.venue?.(), stats: window.__game.stats?.(), frames: document.querySelectorAll('iframe').length })).catch((x) => String(x))));
    throw e;
  });
  await page.evaluate(async () => { const t0 = performance.now(); let n = 0; while (performance.now() - t0 < 3000 || n < 120) { await new Promise(requestAnimationFrame); n++; } });
  if (third) await page.evaluate(() => window.__onfoot.view('third'));
  // (--closeups) the drive scene from the chase camera with the door held open (a posed proof shot)
  if (closeups) {
    await page.evaluate(async () => { const g = window.__game; g.setCam('chase'); g.camBlend = 1; g.doorPose = 1; for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); });
    await page.screenshot({ type: 'jpeg', quality: 82, path: resolve(out, `${name}-${id}-drive-chase-door.jpg`) });
    await page.evaluate(async () => { const g = window.__game; g.doorPose = null; g.setCam('cockpit'); g.camBlend = 1; for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); });
  }
  if (chase) await page.evaluate(async () => { const g = window.__game; g.setCam('chase'); g.camBlend = 1; for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); });
  // (--tight, with --measure: a car 0.4 m off on the driver's side for the whole visit, drawn on foot only: the pictures of a step past a door that can hardly open)
  if (flag('tight')) console.log('  tight bay', JSON.stringify(await page.evaluate(() => window.__onfoot.neighbour(0.4))));
  // 2. Get out
  const getout = await record('Get out', async () => {
    await page.evaluate(([stills, plant, bare]) => {
      window.__bare ??= bare;
      const g = window.__game;
      document.querySelector('.venue-park .getout').click();
      const c = g.crossing, walk = c.walk, rec = window.rec;
      rec.offset = null;   // (each venue its own origin)
      rec.plant = plant; rec.planted = 0;
      // (--bare: the held picture of one scene over the first of the other never shows, so the two scenes themselves are compared)
      if (window.__bare) for (const q of g.composer?.passes ?? []) { const u = q.uniforms?.uHoldK ?? q.material?.uniforms?.uHoldK; if (u && !u.bare) { u.bare = true; Object.defineProperty(u, 'value', { get: () => 0, set() {} }); window.__bare = 'on'; } }
      rec.stills = stills; rec.big = null; rec.heldDrive = rec.heldWalk = null; rec.swapDone = false; rec.ground = null; rec.backHeld = 0;
      const drive = c.drive;
      c.drive = function (eye, dt) {
        if (!this.returning || rec.backHeld === 2) return drive.call(this, eye, dt);
        rec.backHeld = 1; this.clock = () => 0;           // (the clock held until its first picture is taken: the swap's own pose again)
        try { return drive.call(this, eye, dt); } finally { delete this.clock; }
      };
      // (Drive on: the walk's last picture, at the swap pose, taken as it is drawn: the drive covers it in the same tick)
      const drawn = c.drawn;
      c.drawn = function () {
        if (this.returning && this.presented && this.progress <= 0.54 + 1e-6) {
          const t0 = performance.now();
          rec.hx ??= Object.assign(document.createElement('canvas'), { width: 130, height: 281 }).getContext('2d', { willReadFrequently: true });
          rec.hx.drawImage(document.getElementById('view'), 0, 0, 130, 281); rec.heldWalk = rec.hx.getImageData(0, 0, 130, 281).data;
          rec.own = performance.now() - t0;   // (the test's own reading, which waits for the renderer: not the game's script time)
        }
        return drawn.call(this);
      };
      c.walk = function (eye, door, dt) {
        window.__walkCam = eye;
        if (!rec.offset) { const d = (window.__onfoot.yourCar?.() ?? window.__onfoot.outside?.()).door; rec.offset = { x: d.x - door.x, z: d.z - door.z }; }
        return walk.call(this, eye, door, dt);
      };
    }, [flag('stills'), flag('plant'), flag('bare')]);
    await page.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase === 'foot');
    // (the door may still be shutting behind you: its own clock, after you have control)
    await page.evaluate(async () => { for (let i = 0; i < 14; i++) await new Promise(requestAnimationFrame); });
  }, true, 'Get out, from the seat (p <= 0.3)');
  if (await page.evaluate(() => window.__onfootError)) throw Error(await page.evaluate(() => window.__onfootError));
  if (flag('stills')) {
    const url = await page.evaluate(() => window.rec.big?.toDataURL('image/jpeg', 0.8).split(',')[1]);
    if (url) writeFileSync(resolve(out, `${name}-${id}-swap.jpg`), Buffer.from(url, 'base64'));
  }
  const clear = await page.evaluate(() => ({ ...window.__onfoot.doorClear(), avatar: window.__onfoot.avatarShown() }));
  // (--third) the character beside the car, the door shut behind them (or a butterfly held up): a frame of its own
  if (third) await page.screenshot({ type: 'jpeg', quality: 82, path: resolve(out, `${name}-${id}-beside.jpg`) });
  // (--closeups) on foot, beside the car: a fixed camera ahead and out from the driver's door; a butterfly door is
  // held open by your being beside it, an ordinary door is posed open (it shuts behind you)
  if (closeups) {
    await page.evaluate(async (butterfly) => {
      const o = window.__onfoot, g = window.__game, yaw = g.car.root.rotation.y, cx = g.phys.x, cz = g.phys.z;
      const W = (x, y, z) => [cx + x * Math.cos(yaw) + z * Math.sin(yaw), y, cz - x * Math.sin(yaw) + z * Math.cos(yaw)];
      if (!butterfly) o.posedDoor(1);
      o.camera([...W(-4.2, butterfly ? 2.1 : 1.7, -3.4), ...W(-1.2, butterfly ? 1.25 : 0.95, -0.2)]);
      for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
    }, butterflyCar);
    await page.screenshot({ type: 'jpeg', quality: 82, path: resolve(out, `${name}-${id}-walk-door-open.jpg`) });
    log.closeup ??= {}; log.closeup[id] = await page.evaluate(() => ({ door: window.__onfoot.carDoor(), avatar: window.__onfoot.avatarShown(), check: window.__game.doorCheck() }));
    await page.evaluate(async () => { const o = window.__onfoot; o.camera(null); o.posedDoor(null); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
  }
  let bay = null;
  if (neighbour) {
    bay = await page.evaluate(async () => {
      const o = window.__onfoot, g = window.__game, yaw = g.car.root.rotation.y, cx = g.phys.x, cz = g.phys.z;
      const W = (x, y, z) => [cx + x * Math.cos(yaw) + z * Math.sin(yaw), y, cz - x * Math.sin(yaw) + z * Math.cos(yaw)];
      // (a butterfly's leaf goes up inside a 0.9 m bay with room to spare, so that bay need not limit it: it must stay
      // clear there, and be limited, and still clear, with the neighbour 0.4 m off. "Clear" is 10 cm from every collider
      // (car-door-walk.ts). The door stops at the first contact, however little that leaves it open: car-doors.ts bayLimit)
      const tight = o.neighbour(0.4), r = o.neighbour(0.9);
      o.posedDoor(1);
      o.camera([...W(-1.9, 3.6, -4.6), ...W(-1.3, 0.6, -0.2)]);
      for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
      return { ...r, tight, kind: o.carDoor().kind, door: o.carDoor() };
    });
    await page.screenshot({ type: 'jpeg', quality: 82, path: resolve(out, `${name}-${id}-neighbour.jpg`) });
    await page.evaluate(async () => { const o = window.__onfoot; o.camera(null); o.posedDoor(null); o.neighbour(null); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
  }
  // 3. a few steps away from the car and back to its door
  const steps = await record('A few steps, then back to the door', async () => {
    await page.evaluate(async (shut) => {
      const o = window.__onfoot, g = window.__game, p = o.pos();
      const yaw = g.car.root.rotation.y;
      // (--third, a butterfly) a fixed camera ahead of the car on its left, for the picture of the door coming down behind you
      const W = (x, y, z) => [g.phys.x + x * Math.cos(yaw) + z * Math.sin(yaw), y, g.phys.z - x * Math.sin(yaw) + z * Math.cos(yaw)];
      if (shut) o.camera([...W(-4.6, 1.9, -4.4), ...W(-1.6, 0.9, 0.4)]);
      const look = () => {
        const a = o.carDoor?.()?.amount ?? 0;
        if (shut && !window.shutShot && a < 0.75 && a > 0.2) { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = 390; c.height = 844; c.getContext('2d').drawImage(v, 0, 0, 390, 844); window.shutShot = { a, url: c.toDataURL('image/jpeg', 0.88).split(',')[1] }; }
      };
      // out from the driver's side (the car's left) first, then round the compass, 4.5 then 3.5 m: the first spot the
      // page can walk to that ends well clear of the door (past the butterfly hold, 2.4 m)
      let tried = 0, went = null;
      for (const r of [4.5, 3.5]) for (let k = 0; k < 8 && !went; k++) {
        const a = Math.PI + k * Math.PI / 4;           // k 0: the car's -x side
        const lx = Math.cos(a) * r, lz = 0.6 * Math.sin(a) * r;
        const tx = p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), tz = p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
        tried++;
        if (!o.tap(tx, tz)) continue;
        const t0 = performance.now();
        await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
        while (o.pos().moving && performance.now() - t0 < 60000) { await new Promise((r) => requestAnimationFrame(() => queueMicrotask(() => { look(); r(); }))); }
        const q = o.pos(), d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d > 3) went = { k, r, d: +d.toFixed(2) };
      }
      if (shut) { for (let i = 0; i < 40 && !window.shutShot && (o.carDoor?.()?.amount ?? 0) > 0; i++) await new Promise((r) => requestAnimationFrame(() => { look(); r(); })); o.camera(null); }
      window.rec.away = { ...o.pos(), tried, went, door: o.carDoor?.() ?? null, audio: g.audioState?.() ?? null };
    }, third && butterflyCar);
    const shot = await page.evaluate(() => { const s = window.shutShot; window.shutShot = null; return s ?? null; });
    if (shot) { writeFileSync(resolve(out, `${name}-${id}-door-down.jpg`), Buffer.from(shot.url, 'base64')); console.log('  door coming down behind you, picture at', shot.a.toFixed(2)); }
    await page.tap('#onfoot-host #car');
    await page.waitForFunction(() => { const o = window.__onfoot; return !o.pos().moving && o.actions().includes('Drive'); }, null, { timeout: 600000, polling: 'raf' });
    await page.evaluate(async () => { for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); });
  });
  const away = await page.evaluate(() => window.rec.away);
  // 4. Drive on
  const back = await record('Drive on', async () => {
    await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
    await page.waitForFunction(() => !window.__game.venue() && !window.__onfoot, null, { timeout: +(process.env.BACK_WAIT ?? 900000), polling: 1000 }).catch(async (e) => {
      const dump = () => page.evaluate(() => ({ t: Math.round(performance.now()), venue: window.__game.venue(), onfoot: !!window.__onfoot, cross: window.__game.crossState?.(), door: window.__game.carDoor?.(), pos: window.__onfoot?.pos?.() })).catch((x) => String(x));
      console.log('  Drive on did not finish:', JSON.stringify(await dump()));
      await new Promise((r) => setTimeout(r, 20000));
      console.log('  20 s later:', JSON.stringify(await dump()));
      throw e;
    });
    await page.evaluate(async () => { const t0 = performance.now(); let n = 0; while (performance.now() - t0 < 1200 || n < 10) { await new Promise(requestAnimationFrame); n++; } });
    // (the door shuts after you have control: wait for it, in game frames)
    await page.evaluate(async () => { for (let i = 0; i < 400 && (window.__game.carDoor()?.amount ?? 0) > 0; i++) await new Promise(requestAnimationFrame); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
  }, true, 'Drive on, back in the seat (p <= 0.3)');
  const res = { park: analyse(park), getout: analyse(getout), steps: analyse(steps), back: analyse(back), away, clear, bay };
  // the park: the speed it was tapped at, did the car move (it must not: anaheim-park), how far the body dipped and
  // how fast its pitch changed (continuity, in game time)
  const bodies = park.filter((f) => f.body && f.phase === 'parked'), b0 = bodies[0]?.body;
  res.park.tapSpeed = +parkSpeed.toFixed(3);
  res.park.carMoved = b0 ? +Math.max(...bodies.map((f) => Math.hypot(f.body[0] - b0[0], f.body[2] - b0[2]))).toFixed(4) : null;
  res.park.bodyDip = +Math.max(0, ...bodies.map((f) => Math.abs(f.body[4]))).toFixed(4);
  { const pb = park.filter((f) => f.body); let r = 0; for (let i = 1; i < pb.length; i++) r = Math.max(r, Math.abs(pb[i].body[4] - pb[i - 1].body[4]) / gameDt(pb[i].t - pb[i - 1].t)); res.park.pitchRate = +r.toFixed(4); }
  await sheet(resolve(out, `${name}-${id}.jpg`));
  if (flag('pair')) {   // (the two pictures of the swap, the drive's and the walk's, and their difference four times over: where a number over the limit comes from)
    const url = await page.evaluate(() => { const [a, b] = window.__swapPair, W = 130, H = b.length / 4 / W, c = document.createElement('canvas'); c.width = W * 3; c.height = H; const x = c.getContext('2d'), d = new Uint8ClampedArray(b.length); for (let i = 0; i < b.length; i++) d[i] = i % 4 === 3 ? 255 : Math.abs(a[i] - b[i]) * 4; [a, b, d].forEach((p, i) => x.putImageData(new ImageData(new Uint8ClampedArray(p), W, H), i * W, 0)); return c.toDataURL('image/png'); });
    writeFileSync(resolve(out, `${name}-${id}-pair.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  // the door's whole story across get-out + steps + drive-on, as amounts per tick (for the 0 -> open -> 0 checks)
  // (up's own speed: a frame of the game steps at most 0.1 s, Game.ts)
  if (halo) res.hover = { swapOut: getout.filter((f) => f.side === 'drive' && f.hover !== null).at(-1)?.hover ?? null, back0: back.find((f) => f.side === 'drive' && f.hover !== null)?.hover ?? null, end: back.filter((f) => f.hover !== null && f.hover !== undefined).at(-1)?.hover ?? null, step: [park, getout, back].reduce((m, l) => { const h = l.filter((f) => f.side === 'drive' && f.hover !== null); for (let i = 1; i < h.length; i++) m = Math.max(m, Math.abs(h[i].hover - h[i - 1].hover) / Math.min(0.1, Math.max(1 / 60, (h[i].t - h[i - 1].t) / 1000))); return m; }, 0), openUp: [getout, back].flat().reduce((m, f) => (f.side === 'drive' && f.door?.amount > .3 && f.progress !== null && f.progress > .3 ? Math.max(m, f.hover) : m), 0) };
  res.doorTrack = { getout: getout.map((f) => f.door?.amount ?? null), steps: steps.map((f) => f.door?.amount ?? null), back: back.map((f) => f.door?.amount ?? null) };
  if (flag('trace')) res.trace = back.filter((f) => f.cam).map((f) => ({ t: +f.t.toFixed(1), side: f.side, p: f.progress, e: f.cross?.elapsed, v: f.speed, cam: f.cam.map((v) => +v.toFixed(5)), at: f.body.slice(0, 3), yaw: f.yaw, home: f.home }));
  log.venues[id] = res;
  const brief = (k) => { const r = res[k]; return `${k}: ${r.seconds}s ${r.ticks} ticks (drive ${r.drive}/walk ${r.walk}) step ${r.stepSeconds} s, down ${r.down} deg, cam ${r.camMs} m/s ${r.camDps} deg/s fov ${r.fovDps}/s (per 60fps frame ${r.camJump} m ${r.camTurn} deg ${r.fovStep}), swap ${JSON.stringify(r.swap)}, luma min ${r.lumaMin} dark max ${r.darkMax} ${JSON.stringify(r.lumaMinAt)} turn at ${JSON.stringify(r.dpsAt)}, door ${r.doorKind}:${r.doorFirst}->${r.doorMax}->${r.doorLast} open ${r.doorOpenS} s close ${r.doorCloseS} s at-leave ${r.doorAtLeave}, on foot (page clock) open ${r.walkOpenS} s close ${r.walkCloseS} s, script ${r.maxScript} ms, gap ${r.maxGap} ms (median ${r.medianGap}), covered ${r.covered}`; };
  for (const k of ['park', 'getout', 'steps', 'back']) console.log(' ', brief(k));
  console.log('  park: tapped at', res.park.tapSpeed, 'm/s; car moved', res.park.carMoved, 'body pitch peak', res.park.bodyDip, 'rad, pitch rate peak', res.park.pitchRate, 'rad/s');
  console.log('  clear', JSON.stringify(clear), 'bay', JSON.stringify(bay), 'away', JSON.stringify(away));
  return res;
}

try {
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'), null, { timeout: 900000 });
  await page.evaluate(() => {
    // no THREE handle on the hook: borrow the classes from the car's own objects
    const g = window.__game, root = g.car.root;
    g.three = { Vector3: root.position.constructor, Quaternion: root.quaternion.constructor };
    // how long the driving side's GPU release takes at the swap (Game.parkGpu), and the retire call around it
    window.parkTimes = [];
    if (typeof g.parkGpu === 'function') { const f = g.parkGpu; g.parkGpu = function (...a) { const t0 = performance.now(); const r = f.apply(this, a); window.parkTimes.push(+(performance.now() - t0).toFixed(1)); return r; }; }
  });
  log.driving = await page.evaluate(() => window.__game.carId);
  assert.equal(log.driving, car, 'the car under test');
  if (who) assert.equal(await page.evaluate(() => window.__game.settings.character), who, 'the character under test');
  const results = {};
  if (only.includes('lot57')) results.lot57 = await visit('lot57', 880, 58, 1);
  if (only.includes('stoppage')) results.stoppage = await visit('stoppage', 745, 152, 1);
  // the door's clipping report (preview/car-doors.ts doorClearance) on the car as built: the mirror stays clear, no leaf
  // point (away from the hinge) inside the roof or the skin, and the hinge the car's kind asks for
  log.parkGpuMs = await page.evaluate(() => window.parkTimes);
  console.log('  parkGpu ms', JSON.stringify(log.parkGpuMs));
  log.doorCheck = await page.evaluate(() => { const g = window.__game; const c = g.doorCheck?.(); return c && { ...c, hinge: g.car.door.hinge.name }; });
  log.doorCheckAll = await page.evaluate(() => window.__game.doorCheckAll?.() ?? null);
  console.log('  doorCheck', JSON.stringify(log.doorCheck));
  for (const r of log.doorCheckAll ?? []) console.log('  ', r.car, r.kind, 'inside', r.inside, 'mirrorInside', r.mirrorInside, 'mirrorHits', r.mirrorHits, '(left on the body:', r.fixedMirrorHits + ')', 'spawnClear', r.spawnClear, 'roofClear', r.roofClear, r.where.join('; '));
  writeFileSync(resolve(out, `${name}${only.length < 2 ? '-' + only[0] : ''}-log.json`), JSON.stringify(log, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v), 1));
  assert.deepEqual(errors, []);
  if (!measure) {
    const fails = [], slow = [];
    if (shaderErrors.length) fails.push(`${shaderErrors.length} shader programs did not compile: ${[...new Set(shaderErrors)].slice(0, 3).join('; ')}`);
    const expect = (ok, msg) => { if (!ok) fails.push(msg); };
    for (const [id, r] of Object.entries(results)) {
      for (const k of ['park', 'getout', 'steps', 'back']) {
        expect(r[k].covered === 0, `${id} ${k}: ${r[k].covered} ticks under a loading screen, veil or fade`);
        if (r[k].maxScript > SCRIPT_MS) slow.push(`${id} ${k}: a tick's frame callbacks took ${r[k].maxScript} ms (limit ${SCRIPT_MS}) ${JSON.stringify(r[k].maxScriptAt)}`);
      }
      for (const k of ['getout', 'back']) {
        const q = r[k];
        expect(q.camMs <= CAM_MS, `${id} ${k}: the camera moved ${q.camMs} m/s in game time (limit ${CAM_MS}) ${JSON.stringify(q.camAt)}`);
        expect(q.down <= DOWN_DEG, `${id} ${k}: the eye looks ${q.down} degrees down (limit ${DOWN_DEG})`);
        expect(q.camDps <= CAM_DPS, `${id} ${k}: the camera turned ${q.camDps} degrees/s in game time (limit ${CAM_DPS})`);
        expect(q.fovDps <= FOV_DPS, `${id} ${k}: the field of view changed ${q.fovDps} degrees/s (limit ${FOV_DPS})`);
        expect(q.drive >= 3 && q.walk >= 3, `${id} ${k}: both scenes must draw (${q.drive} drive, ${q.walk} walk)`);
        expect(q.swap && q.swap.metres < SWAP_M && q.swap.degrees < SWAP_DEG && q.swap.fov < SWAP_FOV, `${id} ${k}: the swap moved the camera ${JSON.stringify(q.swap)} (limits ${SWAP_M} m, ${SWAP_DEG} deg, ${SWAP_FOV} deg fov)`);
        expect(q.swap && q.swap.held !== null && q.swap.held <= SWAP_DIFF, `${id} ${k}: the picture changed by ${q.swap?.held} at the swap, both scenes held at the same pose (limit ${SWAP_DIFF})`);
        expect(q.swap && q.swap.luma !== null && q.swap.luma <= SWAP_LUMA, `${id} ${k}: the picture's brightness stepped ${q.swap?.luma} at the swap (limit ${SWAP_LUMA})`);
        console.log(`  ${id} ${k}: the picture's change from frame to frame over 0.3 s after the swap ${q.swap?.after?.join(' ')} (before it ${q.swap?.before?.join(' ')})${flag('bare') ? `; the two scenes themselves at one pose ${q.swap?.held}, the car's half ${JSON.stringify(q.swap?.car)}` : ''}`);
        {
          const m = q.meanTrack, low = [];
          m.forEach((v) => { if (v[2] < TRUE_BLACK) low.push(`black, mean ${v[2]} (${v[0]} p${v[1]})`); else if (v[2] > BLOWN) low.push(`blown out, mean ${v[2]} (${v[0]} p${v[1]})`); });
          for (let i = 1; i < m.length - 1; i++) for (let n = 1; n <= DARK_RUN && i + n < m.length; n++) {
            if (Math.max(...m.slice(i, i + n).map((v) => v[2])) < Math.min(m[i - 1][2], m[i + n][2]) * (1 - DARK_DROP)) low.push(`${n} dark: ${m.slice(i - 1, i + n + 1).map((v) => v[2]).join(' ')} (${m[i][0]} p${m[i][1]})`);
          }
          const all = m.map((v) => v[2]).sort((x, y) => x - y), mid = all[all.length >> 1];
          expect(all[0] >= mid * SLOW_DIP, `${id} ${k}: a slow dip: the darkest frame ${all[0]}, the median ${mid} (at least ${SLOW_DIP} of it)`);
          console.log(`  ${id} ${k}: the darkest frame ${(all[0] / mid).toFixed(2)} of the median ${mid}`);
          console.log(`  ${id} ${k}: mean brightness ${Math.min(...m.map((v) => v[2]))} to ${Math.max(...m.map((v) => v[2]))} over ${m.length} frames, the deepest drop under both neighbours ${(100 * Math.max(0, ...m.slice(1, -1).map((v, i) => 1 - v[2] / Math.min(m[i][2], m[i + 2][2])))).toFixed(1)} %`);
          expect(!low.length, `${id} ${k}: ${low.length} frames dark or blown out against their neighbours: ${low.slice(0, 6).join('; ')}`);
        }
        {
          // against the step's own ends (the seat view and the walking view: a dark cabin is dark in the seat too)
          const t = q.lumaTrack, a = t[0], b = t.at(-1), floor = Math.max(LUMA_MIN, Math.min(a[2], b[2]) - LUMA_DIP), ceil = Math.max(a[3], b[3]) + DARK_RISE;
          expect(q.lumaMin >= floor && q.darkMax <= ceil, `${id} ${k}: a frame went dark: mean ${q.lumaMin} (floor ${floor}: ends ${a[2]}, ${b[2]}), near-black share ${q.darkMax} (limit ${ceil.toFixed(2)}: ends ${a[3]}, ${b[3]}) ${JSON.stringify(q.lumaMinAt)}`);
        }
        {
          const t = q.blackTrack, most = Math.max(...t);
          console.log(`  ${id} ${k}: the darkest twentieth ${t[0]} and ${t.at(-1)} at the ends, ${most} at most between${q.ground ? `; the ground at the swap ${q.ground[0]}, ${q.ground[1]} without the lift` : ''}`);
          // (Retro's was whole at the swap, which is one of these ends: there it is measured from the darker end, the seat's.
          // The grey of before 2026-12-28 stood 85 to 90 over it, by day and by night; now 5 to 33, and 54 beside the pale Vela E)
          if (quality === 'low') expect(most <= Math.min(t[0], t.at(-1)) + VEIL_RETRO, `${id} ${k}: a grey over the step: the darkest twentieth of a frame at ${most} (the seat's ${Math.min(t[0], t.at(-1))}; at most ${VEIL_RETRO} over it)`);
          else expect(most <= Math.max(t[0], t.at(-1)) + VEIL, `${id} ${k}: a veil over the step: the darkest twentieth of a frame at ${most} (the ends ${t[0]}, ${t.at(-1)}; at most ${VEIL} over the lighter)`);
          if (k === 'getout' && quality !== 'low') expect(q.ground && q.ground[0] <= q.ground[1] * (1 + GROUND_LIFT), `${id} ${k}: the ground at the swap is ${q.ground?.[0]}, ${q.ground?.[1]} without the step's lift (at most ${GROUND_LIFT * 100} % over)`);
        }
        expect(q.stepSeconds > 0.5 && q.stepSeconds <= STEP_MAX, `${id} ${k}: the step took ${q.stepSeconds} game seconds (limit ${STEP_MAX})`);
      }
      const T = DOOR_T[butterflyCar ? 'butterfly' : 'swing'], near = (v, want) => v !== null && Math.abs(v - want) <= DOOR_TOL;
      expect(near(r.getout.doorOpenS, T.open), `${id} get-out: the door opened in ${r.getout.doorOpenS} s (want ${T.open} +- ${DOOR_TOL})`);
      expect(near(r.back.doorCloseS, T.close), `${id} drive-on: the door shut in ${r.back.doorCloseS} s (want ${T.close} +- ${DOOR_TOL})`);
      if (!butterflyCar) expect(near(r.getout.doorCloseS, T.close), `${id} get-out: the door shut in ${r.getout.doorCloseS} s (want ${T.close} +- ${DOOR_TOL})`);
      else {
        // a butterfly stays up while you stand beside the car (the owner's Rovente brief) and comes down as you walk off:
        // timed on the page's own clock, that shutting and the opening as you come back
        expect(near(r.steps.walkCloseS, T.close), `${id} on foot: the door came down behind you in ${r.steps.walkCloseS} s (want ${T.close} +- ${DOOR_TOL})`);
        expect(near(r.steps.walkOpenS, T.open), `${id} on foot: the door rose as you came back in ${r.steps.walkOpenS} s (want ${T.open} +- ${DOOR_TOL})`);
      }
      if (chase) expect(r.getout.doorAtNear !== null && r.getout.doorAtNear >= 0.5, `${id} get-out: the camera came within ${CHASE_NEAR} m of the doorway with the door ${r.getout.doorAtNear} open (at least half)`);
      if (!chase) expect(r.getout.doorAtLeave !== null && r.getout.doorAtLeave >= 0.45, `${id} get-out: the eye left the seat with the door ${r.getout.doorAtLeave} open (at least half)`);
      expect(r.park.bodyDip >= PITCH_MIN && r.park.pitchRate <= PITCH_DPS, `${id} park: nose dip ${r.park.bodyDip} rad (at least ${PITCH_MIN}), pitch rate ${r.park.pitchRate} rad/s (limit ${PITCH_DPS})`);
      expect(r.park.tapSpeed > 1.5, `${id} park: tapped at ${r.park.tapSpeed} m/s (from a roll, over 1.5)`);
      expect(r.clear?.spawn !== null && r.clear.spawn >= SPAWN_CLEAR, `${id}: the leaf passes ${r.clear?.spawn} m from a person at the spawn point (at least ${SPAWN_CLEAR})`);
      if (third) expect(r.clear?.avatar === true, `${id}: the character is drawn and in view after Get out (third person)`);
      const au = r.away?.audio;
      expect(!au || !au.held || au.game !== 'running', `${id}: the game's sound woke while the walk held it ${JSON.stringify(au)}`);
      if (neighbour) expect(r.bay && (r.bay.kind === 'butterfly' || r.bay.limit < 1) && r.bay.inside === 0 && r.bay.tight.limit < 1 && r.bay.tight.inside === 0, `${id}: the bay with a neighbour ${JSON.stringify(r.bay)} (limited, no leaf point in it)`);
      expect(r.park.carMoved < 0.02, `${id} park: the car moved ${r.park.carMoved} m after the tap`);
      const butterfly = butterflyCar;
      const kinds = [r.getout.doorKind, r.back.doorKind];
      expect(kinds.every((k) => k === (butterfly ? 'butterfly' : 'swing')), `${id}: door kinds ${kinds} for ${car}`);
      expect(butterfly ? r.getout.doorRise > 0.5 : (halo ? r.getout.doorRise > 0.015 && r.getout.doorRise < 0.12 : r.getout.doorRise < 0.05), `${id}: the door's leaf rose ${r.getout.doorRise} m (butterfly: up, ordinary: flat, the Halo's leaning hinge: 2 to 12 cm over a kerb)`);
      if (halo) expect(r.hover.swapOut !== null && r.hover.swapOut <= 0.02 && r.hover.back0 <= 0.02 && r.hover.end > 0 && r.hover.step < 2.6, `${id}: the float ${JSON.stringify(r.hover)} (down at both swaps, lifting at the end, never a jump)`);
      // 0 -> open -> 0: get-out opens (from shut), and the door is shut again once you have walked over 3 m away;
      // the drive-on opens it again and it is shut once you're back in the seat
      const t = r.doorTrack, num = (a) => a.filter((v) => v !== null);
      const go = num(t.getout), st = num(t.steps), bk = num(t.back);
      expect(go[0] < 0.02 && Math.max(...go) > 0.95, `${id} get-out: door ${go[0]} -> ${Math.max(...go)}`);
      expect(r.away?.went, `${id}: could not walk more than 3 m from the door (${r.away?.tried} spots tried)`);
      expect(r.away?.door && r.away.door.amount < 0.02, `${id}: the door once walked away (${JSON.stringify(r.away?.went)}): ${JSON.stringify(r.away?.door)}`);
      expect(Math.max(...bk) > 0.95 && bk.at(-1) < 0.02, `${id} drive-on: door peak ${Math.max(...bk)}, end ${bk.at(-1)}`);
      expect(st.length > 0, `${id}: the door was read while walking`);
    }
    const dc = log.doorCheck;
    expect(dc && dc.inside === 0, `door clipping: ${JSON.stringify(dc)} (leaf or mirror points inside the roof or the skin)`);
    expect(dc && dc.mirrorCarried && dc.mirrorHits === 0, `door mirror: ${JSON.stringify(dc)} (carried on the leaf, no leaf sample in its housing or stalk)`);
    expect(dc && dc.follow && dc.follow.inside === 0 && dc.follow.ahead === 0 && dc.follow.samples > 50, `the cockpit's door card and glass: ${JSON.stringify(dc?.follow)} (none through the screen, the pillar or the dash, none ahead of its cut)`);
    expect(dc && dc.hinge === (butterflyCar ? 'left-butterfly' : halo ? 'left-coach-door' : 'left-door'), `hinge ${dc?.hinge}`);
    for (const x of log.doorCheckAll ?? []) {
      expect(x.inside === 0 && x.mirrorHits === 0, `${x.car} ${x.kind}: ${x.inside} samples inside the body, ${x.mirrorHits} in the mirror ${x.where.join('; ')}`);
      expect(x.spawnClear >= SPAWN_CLEAR, `${x.car} ${x.kind}: the leaf passes ${x.spawnClear} m from a person at the spawn point (at least ${SPAWN_CLEAR})`);
    }
    expect((log.doorCheckAll ?? []).length >= 12, `doorCheckAll covers every body and both kinds (${log.doorCheckAll?.length})`);
    const run = +(process.env.GETOUT_RUN ?? 1);
    if (slow.length && !fails.length && run < 3) again = run + 1;
    else fails.push(...slow);
    // (every run's longest tick stands in the output, whatever comes of it, so a stall that comes and goes is seen)
    const longest = Object.entries(results).flatMap(([id, r]) => ['park', 'getout', 'steps', 'back'].map((k) => [r[k].maxScript, `${id} ${k}`])).sort((a, b) => b[0] - a[0])[0], ticks = [...JSON.parse(process.env.GETOUT_TICKS ?? '[]'), `run ${run}: ${longest[0]} ms (${longest[1]})`];
    process.env.GETOUT_TICKS = JSON.stringify(ticks); console.log(`longest tick, limit ${SCRIPT_MS} ms: ${ticks.join('; ')}`);
    if (again) console.log(`run ${run}: only the time was over\n  ` + slow.join('\n  '));
    else if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exitCode = 1; }
    else console.log(run > 1 ? `FLAKY getout-doors (run ${run} passed, the ${run === 2 ? 'one' : 'two'} before it took too long over a tick: ${ticks.join('; ')})` : 'PASS getout-doors', car, Object.keys(results).join(','), Object.entries(results).map(([id, r]) => `${id}: swap moved ${r.getout.swap.moved}/${r.back.swap.moved} m, picture ${r.getout.swap.held}/${r.back.swap.held} (not judged: top strip ${r.getout.swap.top}/${r.back.swap.top}, worst tile ${r.getout.swap.tile}/${r.back.swap.tile} at ${r.getout.swap.at})`).join('; '));
  }
} finally { await browser.close(); }
if (again) process.exitCode = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, GETOUT_RUN: String(again) } }).status ?? 1;
