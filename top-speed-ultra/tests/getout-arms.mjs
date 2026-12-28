// node tests/getout-arms.mjs [dist/top-speed-ultra.html] [--cars=oc-hyper,rossini-gt] [--who=chad,luna] [--venue=lot57|stoppage]
//   [--quality=low|high|ultra] [--w=393 --h=739] [--reduced] [--third] [--vespera] [--halo] [--monarch] [--log=file.json]
// The driver's arms on the way out of the car and back in (owner, 2026-12-27: "make the arm match the length and animation
// when getting out the car as it looks weird and extended"). The real game, parked at the venue, one 60th of a second at a
// time (film-lib.mjs): Get out, then Drive on, for each car with each driver. In every frame the drive draws it reads both arms
// (preview/hands-step.ts, onfoot/blocky/arms.ts) and checks that:
//   - the upper arm and the forearm keep their lengths (LEN of at rest), and no hand is further from its shoulder than they are long;
//   - the shoulders go with the head: as far from the eye as in the seat, to BODY metres (until this change they stayed in the
//     seat, 1.4 m behind the eye at the swap, and the sleeve you looked back at was the "extended" arm);
//   - no hand is left on the wheel: once the eye has gone AWAY metres both are LEFT metres off it;
//   - no jumps: a hand and an elbow move STEP metres at most from one frame to the next, and that changes by JOLT at most;
//   - an arm never fills the picture: SLAB of it at most, or COVER times what it covers at rest where that is more (upright the
//     seated arms cover 3 to 7 %, v116's left sleeve 11 to 22 %), and at the swap none is in view, as the walking page draws none;
//   - neither forearm passes through the car: nothing of it that is in the picture lies across the line from elbow to wrist
//     (the hand is not tested: it lies on the door and the sill; frames in which only the sleeve's edge, SLEEVE metres out, meets
//     the car are printed, not failed: it brushes the door's rear jamb on its way over the sill);
//   - the arms are drawn in every frame of it, and a hand or a forearm turns TURN degrees at most from one to the next;
//   - an arm leaves the picture whole and comes into it whole: in no frame is less of it left above the lower edge than TIP of the
//     picture's height (v119: one lone fingertip at the edge for a frame or two, just before you are out), and it is never let
//     go of, or taken up again, with more than WHOLE of the height still in view (no hand that
//     vanishes; it moves up to 9 % of the height in a frame, so it can be at 17 % one frame and under a palm the next);
//   - and with you seated again the hands are where they were.
// v116 fails the second, third and fifth of them on every car.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { FILM } from './film-lib.mjs';
import { asUtf8, tryOn } from './try-on.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.split('=')[1] ?? d, flag = (k) => process.argv.includes('--' + k);
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html';
const cars = arg('cars', process.argv.includes('--vespera') ? 'rossini-corsa' : process.argv.includes('--halo') || process.argv.includes('--monarch') ? 'vela-e' : 'oc-hyper,rossini-scarlatta,rossini-gt').split(','), people = arg('who', 'chad').split(','), quality = arg('quality', 'low');
const [link, s, lane] = { lot57: [880, 58, 1], stoppage: [745, 152, 1] }[arg('venue', 'lot57')];
const LEN = 0.01, BODY = 0.02, AWAY = 0.35, LEFT = 0.12, STEP = 0.13, JOLT = 0.05, SLAB = 0.08, COVER = 1.25, HOME = 0.01, TURN = 30, SLEEVE = 0.03, TIP = 0.08, WHOLE = 0.2, worn = flag('vespera') ? 'oc_vespera' : flag('halo') ? 'oc_halo' : flag('monarch') ? 'oc_monarch' : '';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +arg('w', 393), height: +arg('h', 739) }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: flag('reduced') ? 'reduce' : 'no-preference' });
page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(FILM);
if (flag('monarch')) await page.addInitScript(tryOn, 'oc_monarch');   // (the owner's test build alone: tried on, never owned)
// (three's own classes for the measuring: the game keeps its copy to itself)
const T3 = (await build({ stdin: { contents: "export { WebGLRenderTarget, Raycaster, Vector3, Quaternion, Matrix4 } from 'three';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', globalName: 'T3', logLevel: 'error' })).outputFiles[0].text;
const driver = (who) => (who === 'none' ? { character: null } : { character: who, packTest: true, presentation: who === 'chad' ? 'm' : 'f' });
await page.addInitScript(({ car, who, quality, worn }) => {
  // (a player who owns Luna: she is a case item)
  localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: worn ? ['luna', worn] : ['luna'], equipped: worn ? { body: worn } : {} }));
  if (worn) localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', car], car }));
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality, style: quality === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear', ...who }));
  localStorage.setItem('tsu.ownerCar', car);
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
}, { car: cars[0], who: driver(people[0]), quality, worn });
await page.goto(pathToFileURL(flag('monarch') ? await asUtf8(html) : resolve(html)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: 'Start run', exact: true }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
await page.evaluate(async ({ link, s, lane }) => {
  const g = window.__game;
  await g.warmIdle(); g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
  g.placeCar(g.city.graph.links[link].path(), s, lane, 0.3); g.stream(300); g.fastForward(0.3, { brake: 1 }); g.input.clear();
}, { link, s, lane });
await page.addScriptTag({ content: T3 });
await page.evaluate((SLEEVE) => {
  const g = window.__game, { Vector3: V, Quaternion, Matrix4, Raycaster, WebGLRenderTarget } = window.T3, w = Math.round(innerWidth / 3), h = Math.round(innerHeight / 3);
  const small = new WebGLRenderTarget(w, h), ray = new Raycaster(), px = new Uint8Array(w * h * 4);
  // how much of the picture one arm covers: it alone, drawn small (nothing in front of it, so never less than what you see)
  // [its share of the picture, how high up in it its highest point is (share of the height)]
  const cover = (a, side, cam) => {
    const r = g.renderer, other = ['upper', 'fore', 'hand'].map((n) => a.getObjectByName(n + (1 - side))), rt = r.getRenderTarget(), alpha = r.getClearAlpha(), auto = r.autoClear;
    const own = other.map((b) => [b.scale.x, b.position.clone()]); other.forEach((b) => { b.scale.setScalar(1e-6); b.position.copy(own[0][1]); });      // (all of it in one point: from joint to joint it leaves specks)
    r.autoClear = true; r.setClearAlpha(0); r.setRenderTarget(small); r.render(a, cam);
    r.readRenderTargetPixels(small, 0, 0, w, h, px);
    r.setRenderTarget(rt); r.setClearAlpha(alpha); r.autoClear = auto; other.forEach((b, i) => { b.scale.setScalar(own[i][0]); b.position.copy(own[i][1]); }); a.updateMatrixWorld(true);
    let n = 0, top = -1; for (let i = 3; i < px.length; i += 4) if (px[i] > 8) { n++; top = (i >> 2) / w | 0; }
    return [n / (w * h), (top + 1) / h];
  };
  // what the seat sees of the car that lies between an elbow and its wrist, in the picture
  const inside = (p, cam) => { const q = p.clone().project(cam); return Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && Math.abs(q.z) < 1; };
  const through = (a, root, E0, W0, cam, R) => {
    const list = []; root.traverseVisible((o) => { if (o.isMesh && !/shadow|glow|glare|neon|beam|light/i.test(o.name)) list.push(o); });
    const mine = new Set(); a.traverse((o) => mine.add(o)); const parts = list.filter((o) => !mine.has(o)), hit = new Set();
    const wide = W0.clone().sub(E0).cross(new V(0, 1, 0)).normalize().multiplyScalar(R);
    for (const k of R ? [1, -1] : [0]) for (const back of [0, 1]) { const E = E0.clone().addScaledVector(wide, k), W = W0.clone().addScaledVector(wide, k), [p, q] = back ? [W, E] : [E, W]; const d = q.clone().sub(p); ray.far = d.length(); ray.set(p.clone().applyMatrix4(root.matrixWorld), d.normalize().transformDirection(root.matrixWorld)); for (const k of ray.intersectObjects(parts, false)) if (inside(k.point, cam)) hit.add(k.object.name || k.object.parent?.name || '?'); }
    return [...hit].join('+');
  };
  /** both arms in the frame just drawn, in the car's own frame */
  window.__arms = () => {
    const root = g.car.root, a = g.car.arms.group, cam = g.camera; root.updateMatrixWorld(true); cam.updateMatrixWorld();
    const inv = new Matrix4().copy(root.matrixWorld).invert(), local = (v) => v.applyMatrix4(inv), at = (n) => local(new V().setFromMatrixPosition(a.getObjectByName(n).matrixWorld));
    const eye = local(new V().setFromMatrixPosition(cam.matrixWorld));
    return { p: g.crossing?.progress ?? 0, turn: g.crossing?.turn ?? null, eye: eye.toArray(), arms: [0, 1].map((side) => {
      const of = (p) => local(p.clone().applyMatrix4(a.matrixWorld)), A = g.car.arms, S = A.shoulders ? of(A.shoulders[side]) : at('upper' + side), E = of(A.sunPoints[side * 3 + 2]), W = of(A.sunPoints[side * 3 + 1]);
      const [share, high] = a.visible ? cover(a, side, cam) : [0, 0];
      return { S: S.toArray(), E: E.toArray(), W: W.toArray(), u: S.distanceTo(E), f: E.distanceTo(W), eye: S.distanceTo(eye), shown: a.visible, turn: ['fore', 'hand'].map((n) => new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(new Matrix4().multiplyMatrices(inv, a.getObjectByName(n + side).matrixWorld))).toArray()), cover: share, high, drawn: a.getObjectByName('hand' + side).scale.x > 0.5, through: a.visible ? through(a, root, E, W, cam, 0) : '', brush: a.visible ? through(a, root, E, W, cam, SLEEVE) : '' };
    }) };
  };
  /** one half of the visit filmed: every frame the drive draws, from the tap to `end` */
  window.__visit = async (tap, end) => {
    const film = window.__film, out = [window.__arms()]; let after = 0; film.start(); tap();
    for (let i = 0; i < 400; i++) {
      await film.step(1000 / 60);
      const c = g.crossing;
      if ((c?.active && c.progress <= 0.54 && !c.presented) || !g.venue()?.phase) out.push(window.__arms());
      if (end() && ++after > 6) break;
    }
    film.stop(); return out;
  };
}, SLEEVE);

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), SIDE = ['right', 'left'], log = {}, bad = [];
let t0 = Date.now();
for (const who of people) for (const car of cars) {
  const what = `${car} ${who}`;
  await page.evaluate(async ({ car, who }) => { const g = window.__game; window.__updateSettings(who); g.chooseOwnerCar(car); await g.applyCarChoice(); for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame); }, { car, who: driver(who) });
  assert.equal(await page.evaluate(() => window.__game.car.cfg.car), car, 'the car asked for is the one on the road');
  if (worn) assert.equal(await page.evaluate(() => window.__game.bodyOn(window.__game.driving) + '/' + !!window.__game.car.hover), worn + '/' + (worn !== 'oc_vespera'), 'and it wears the body asked for');
  await page.waitForSelector('.venue-prompt:not(.street-prompt)');
  await page.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
  await page.waitForSelector('.venue-park .getout');
  await page.waitForFunction(() => window.__onfoot && window.__game.staged?.cross.ready, null, { polling: 250 });
  await page.evaluate(async () => { for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame); });
  const rest = await page.evaluate(() => window.__arms());
  const out = await page.evaluate(() => window.__visit(() => document.querySelector('.venue-park .getout').click(), () => window.__game.venue()?.phase === 'foot'));
  await page.evaluate(async () => { for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame); });
  if (flag('third')) await page.evaluate(() => [...document.querySelectorAll('#onfoot-host button')].find((b) => /3rd/.test(b.textContent))?.click());
  await page.waitForFunction(() => window.__onfoot.actions().includes('Drive'), null, { polling: 250 });
  const back = await page.evaluate(() => window.__visit(() => [...document.querySelectorAll('#onfoot-host #act')].find((b) => /^Drive$/.test(b.textContent.trim())).click(), () => !window.__game.venue()?.phase));
  log[what] = { rest, out, back };
  const say = [];
  for (const [leg, frames] of [['out', out], ['back', back]]) for (const side of [0, 1]) {
    const arm = frames.map((f) => f.arms[side]), home = rest.arms[side], most = (k) => Math.max(...k), name = `${what} ${leg} ${SIDE[side]}`;
    const need = (ok, why) => { if (!ok) bad.push(`${name}: ${why}`); };
    const long = most(arm.map((a) => Math.max(Math.abs(a.u / home.u - 1), Math.abs(a.f / home.f - 1)))), reach = most(arm.map((a) => D(a.S, a.W))), body = most(arm.map((a) => Math.abs(a.eye - home.eye)));
    const gone = frames.filter((f) => D(f.eye, rest.eye) > AWAY).map((f) => D(f.arms[side].W, home.W)), left = gone.length ? Math.min(...gone) : Infinity;
    const jump = { step: 0, jolt: 0 };
    for (const j of ['W', 'E']) for (let i = 1; i < arm.length; i++) {
      jump.step = Math.max(jump.step, D(arm[i][j], arm[i - 1][j]));
      if (i > 1) jump.jolt = Math.max(jump.jolt, Math.hypot(...[0, 1, 2].map((k) => arm[i][j][k] - 2 * arm[i - 1][j][k] + arm[i - 2][j][k])));
    }
    const spin = most([0, 1].flatMap((k) => arm.slice(1).map((a, i) => 2 * Math.acos(Math.min(1, Math.abs(a.turn[k].reduce((n, v, j) => n + v * arm[i].turn[k][j], 0)))) * 180 / Math.PI)));
    const cover = most(arm.map((a) => a.cover)), swap = (leg === 'out' ? arm.at(-1) : arm[1]).cover, through = [...new Set(arm.map((a) => a.through).filter(Boolean))];
    need(long <= LEN, `a bone changes length by ${(long * 100).toFixed(1)} %`);
    need(reach <= home.u + home.f, `the hand is ${reach.toFixed(2)} m from its shoulder, the arm ${(home.u + home.f).toFixed(2)} m`);
    need(body <= BODY, `the shoulder is up to ${body.toFixed(2)} m from where the head has taken it`);
    need(left >= LEFT, `the hand is still on the wheel (${left.toFixed(2)} m from its grip) with the eye ${AWAY} m away`);
    need(jump.step <= STEP && jump.jolt <= JOLT, `a jump: ${(jump.step * 100).toFixed(1)} cm in a frame, changing by ${(jump.jolt * 100).toFixed(1)} cm`);
    need(spin <= TURN, `it turns ${spin.toFixed(0)} degrees in one frame`);
    need(arm.every((a) => a.shown), `the arms are not drawn in ${arm.filter((a) => !a.shown).length} frames`);
    need(cover <= Math.max(SLAB, COVER * home.cover), `it covers ${(cover * 100).toFixed(1)} % of the picture, ${(home.cover * 100).toFixed(1)} % at rest`);
    need(swap < 0.002, `${(swap * 100).toFixed(1)} % of the picture is arm at the swap`);
    const tips = arm.flatMap((a, i) => (a.high > 0 && a.high < TIP ? [`${i} (${(a.high * 100).toFixed(1)} %)`] : [])), whole = most(arm.slice(1).map((a, i) => (a.drawn !== arm[i].drawn ? Math.max(a.high, arm[i].high) : 0)));
    need(!tips.length, `only fingertips of it are in the picture in ${tips.length} frames: ${tips.join(', ')}`);
    need(whole <= WHOLE, `it vanishes or appears in one frame with ${(whole * 100).toFixed(1)} % of the picture's height still in view`);
    need(!through.length, `the forearm goes through ${through.join(', ')}`);
    if (leg === 'back') need(D(arm.at(-1).W, home.W) <= HOME, `the hand comes back ${(D(arm.at(-1).W, home.W) * 100).toFixed(1)} cm from where it was`);
    say.push(`${leg} ${SIDE[side]}: reach ${reach.toFixed(2)}, off the wheel ${left.toFixed(2)}, step ${(jump.step * 100).toFixed(1)}/${(jump.jolt * 100).toFixed(1)} cm, turn ${spin.toFixed(0)}, at the edge ${tips.length} fingertip frames and gone at ${(whole * 100).toFixed(1)} %, cover ${(cover * 100).toFixed(1)}/${(home.cover * 100).toFixed(1)} %, sleeve's edge at the car in ${arm.filter((a) => a.brush).length} frames`);
  }
  console.log(`${what} (${out.length} + ${back.length} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s)\n  ${say.join('\n  ')}`); t0 = Date.now();
}
if (arg('log')) writeFileSync(arg('log'), JSON.stringify(log));
await browser.close();
assert.deepEqual(errors, [], 'no page errors');
assert.deepEqual(bad, [], `${bad.length} failed`);
console.log('PASS getout-arms', cars.join(','), people.join(','));
