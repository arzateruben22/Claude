// The OC Halo sells no speed (owner, 2026-12-23: "it starts at the starter car's speed, then gets the Vela E's speed once they've
// earned that car. Nobody waits, and nobody pays for speed."), in the built game with its switch on, as a player (not owner mode).
//   node tests/halo-build.mjs <folder> && node --experimental-strip-types --no-warnings tests/halo-speed.mjs <folder>/dist/top-speed-ultra.html
//   1. on, the drive is the Rossini GT's to the last bit, streets and freeway; and the Vela E's once that one is earned;
//   2. the same in Pursuit and in a round of Cops and Robbers: every figure of the car (its spec, grip, top, pay cap);
//   3. earned in the middle of a drive: that drive ends as it began, the next one is the Vela E's, still in the Halo;
//   4. a record carries the car whose numbers were driven;
//   5. nothing gets round it: bought but no Vela E, owner mode lending every car, the Vela E chosen, taken off and on again.
// It draws no frames while it compares (Game's loop is held): the physics and the path are the game's.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = process.argv[2] ?? 'dist/top-speed-ultra.html';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 195, height: 422 }, isMobile: true, hasTouch: true }), errors = [];
page.setDefaultTimeout(300000); page.on('pageerror', (e) => errors.push(e.message));
const { fresh } = await import('../src/ultra/rules.ts');
await page.addInitScript((ledger) => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: false, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'night', weather: 'clear' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  localStorage.setItem('oc.ultra.sandbox.v1', ledger);
}, JSON.stringify({ ...fresh(Date.now() - 60000), owned: ['oc_halo'] }));
try {
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  const r = await page.evaluate(async () => {
    const g = window.__game, out = { log: [] }, H = 'oc_halo', GT = 'rossini-gt', VELA = 'vela-e';
    const wallet = () => JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1'));
    out.owned = wallet().owned; out.owner = g.ownerMode;
    // (a drive's own event can land in the same moment and move the wallet on: asked again, as the garage's message says to)
    const wear = async (item) => { for (let i = 0; i < 6; i++) { const at = wallet().equipped.body ?? ''; if (at === item) return; if (await new Promise((ok) => dispatchEvent(new CustomEvent('ocu:equip', { detail: { slot: 'body', item, expected: at, complete: ok } })))) return; await new Promise((r) => setTimeout(r, 60)); } throw Error('not worn: ' + item); };
    const rnd = Math.random, seed = () => { let r = 12345; Math.random = () => { r = (r * 16807) % 2147483647; return r / 2147483647; }; };
    const plain = (v) => typeof v === 'number' || typeof v === 'boolean' || ArrayBuffer.isView(v) || (v && typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) && Object.values(v).every((x) => typeof x === 'number' || typeof x === 'boolean'));
    // (what the car's choice sets is never put back by hand: it is what is compared)
    const KEEP = ['raf', 'frames', 'carGrip', 'earnCap', 'starts'];
    const hold = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => plain(v) && !KEEP.includes(k)).map(([k, v]) => [k, structuredClone(v)]));
    const put = (o, h) => { for (const [k, v] of Object.entries(h)) if (typeof v === 'object') { if (ArrayBuffer.isView(v)) o[k].set(v); else Object.assign(o[k], v); } else { const d = Object.getOwnPropertyDescriptor(o, k); if (d?.writable) o[k] = v; } };
    const facts = () => ({ car: g.driving, grip: g.carGrip, cap: g.earnCap, top: g.carTop(), hyper: !!g.hyperOn });
    // the car alone, flat out and then on the brakes, from the same numbers: its power, gears, weight and tyres
    let bare = null;
    const pull = (path) => { const p = g.phys; bare ??= hold(p); put(p, bare); p.place?.(path, 500, 0, 0); p.s = 500; p.vx = 5; const t = [], c = { ...g.input.c, throttle: 1, brake: 0, steer: 0, handbrake: false };
      for (let i = 0; i < 1500; i++) { if (i > 1200) { c.throttle = 0; c.brake = 1; } else c.steer = i > 700 ? .02 * Math.sin(i / 40) : 0; p.step(1 / 60, c, path, g.net); t.push([p.s, p.d, p.vx, p.vy, p.r, p.gear, p.rpm].join()); if (p.s > path.len - 900) p.s = 500; } return t; };
    let held = null;
    const drive = (d) => { held ??= [g, g.phys, g.input.c].map((o) => [o, hold(o)]); for (const [o, h] of held) put(o, h);
      seed(); g.traffic.reseed(7); g.placeCar(d.path, d.s, d.lane, d.v); g.stream(300); g.acc = 0; g.steps = 0; g.time = 100; const t = [];
      for (let i = 0; i < d.t * 60; i++) { g.fastForward(1 / 60, {}, d.cruise); g.time += 1 / 60; const p = g.phys; t.push([p.s, p.d, p.vx, p.vy, p.psi, p.r, p.y, p.gear, p.rpm, g.path.id].join()); } return t; };
    const same = (a, b) => a.length === b.length && a.filter((x, i) => x !== b[i]).length;
    const start = async (mode, at) => { g.paused = false; await g.start(mode, at, null, { explicitStart: true }); g.paused = true; };
    const fwy = () => [...g.net.paths].filter((p) => p.len > 4000 && !/Blvd|Ave|St$/.test(p.label)).sort((a, b) => (a.id > b.id ? 1 : -1))[0];
    const set = async (item, car) => { await wear(item); g.profile.choose(car); g.applyCarChoice(); };
    const body = () => ({ body: g.bodyOn(g.driving), shell: g.shell, name: g.carName, floats: !!g.car.hover });
    const compare = async (label, car) => {
      await start('free', 'I-405 North'); held = null; bare = null; const f = fwy(), D = { path: f, s: 500, lane: 1, v: 45, cruise: 104, t: 9 };
      await set('', car); drive(D); drive(D); const a = drive(D), a2 = drive(D), pa = pull(f), fa = facts(), off = body();
      await set(H, car); drive(D); const b = drive(D), pb = pull(f), fb = facts(), on = body();
      out[label] = { again: same(a, a2), diff: same(a, b), pull: same(pa, pb), fa, fb, off, on, mph: +(Math.max(...pb.map((x) => +x.split(',')[2])) * 2.23694).toFixed(1), trace: pb[900] };
      await start('free', 'Anaheim: Harbor Blvd'); held = null; const S = { path: g.city.graph.links[880].path(), s: 20, lane: 1, v: 8, cruise: 16, t: 9 };
      await set('', car); drive(S); drive(S); const c = drive(S), c2 = drive(S); await set(H, car); drive(S); const e = drive(S);
      out[label].streets = { again: same(c, c2), diff: same(c, e) };
      // the scored modes: Pursuit, and a round of Cops and Robbers (both cars pull from the same numbers)
      for (const mode of ['survival', 'tag']) { const x = {}; bare = null; for (const item of ['', H]) { await wear(item); g.profile.choose(car); g.paused = false; await g.start(mode === 'tag' ? 'free' : mode, mode === 'tag' ? 'Anaheim: Harbor Blvd' : 'I-405 North', null, { explicitStart: true, tag: mode === 'tag' }); g.paused = true; x[item || 'own'] = { ran: g.tag ? 'tag' : g.mode, facts: facts(), pull: pull(fwy()), run: g.runFacts(1, 1).model, worn: g.car.config?.car }; }
        out[label][mode] = { ran: [x.own.ran, x[H].ran], diff: same(x.own.pull, x[H].pull), own: x.own.facts, halo: x[H].facts, record: x[H].run, shell: x[H].worn }; }
      g.quitToMenu();
    };
    await compare('before', GT);
    // earned in the middle of a drive, by the last tenth of a mile
    g.profile.choose(GT); await wear(H); await start('free', 'I-405 North');
    const need = g.progress.carGate(VELA).need; g.progress.s.miles = need - .02; const toasts = [], say = g.ev.toast; g.ev.toast = (t, ...a) => { toasts.push(t); return say?.(t, ...a); };
    g.paused = false; const p0 = fwy(); g.placeCar(p0, 500, 1, 45); const f0 = facts(); for (let i = 0; i < 12 && !g.profile.p.vehicles.includes(VELA); i++) { g.fastForward(1, {}, 60); await new Promise((r) => setTimeout(r, 30)); }
    out.mid = { earned: g.profile.p.vehicles.includes(VELA), before: f0, during: facts(), record: g.runFacts(1, 1).model, chosen: g.profile.p.car, still: g.car.config?.car, waits: g.carWaits };
    await start('free', 'I-405 North'); out.mid.next = facts(); out.mid.nextBody = body(); out.mid.record2 = g.runFacts(1, 1).model; await new Promise((r) => setTimeout(r, 3000)); out.mid.toasts = toasts.filter((t) => /Vela|Halo/.test(t));
    // the same in a Pursuit run that is then ended: it ends, and is filed, in the car it began in
    g.quitToMenu(); g.profile.p.vehicles = [GT]; g.profile.choose(GT); g.progress.s.miles = need - .02; await wear(H); g.applyCarChoice(); await start('survival', 'I-405 North'); g.paused = false; g.placeCar(fwy(), 500, 1, 45); const f1 = facts();
    for (let i = 0; i < 12 && !g.profile.p.vehicles.includes(VELA); i++) { g.fastForward(1, {}, 60); await new Promise((r) => setTimeout(r, 30)); }
    out.pursuit = { mode: g.mode, before: f1, earned: g.profile.p.vehicles.includes(VELA), during: facts() }; g.endRun('Busted'); await new Promise((r) => setTimeout(r, 1500)); out.pursuit.after = facts();
    out.pursuit.filed = Object.values(localStorage).filter((v) => v.includes('"model"') && v.includes('survival')).flatMap((v) => [...v.matchAll(/"mode":"survival","model":"([^"]+)"/g)].map((m) => m[1]));
    await start('survival', 'I-405 North'); out.pursuit.next = facts(); g.quitToMenu();
    await compare('after', VELA);
    // with the Vela E earned the GT is only the GT: the body goes by the car it drives as
    await set(H, GT); out.gtAfter = { ...body(), ...facts() };
    // round it: a player without the Vela E, every car lent by owner mode, and the Vela E picked
    g.profile.p.vehicles = [GT]; g.progress.s.miles = 0; await wear(''); await wear(H); g.applySettings?.({ ...g.settings, owner: true }); g.settings.owner = true; g.chooseOwnerCar(GT); g.applyCarChoice(); const o1 = { ...body(), ...facts() };
    g.chooseOwnerCar(VELA); g.applyCarChoice(); const o2 = { ...body(), ...facts() }; out.owned2 = { gt: o1, vela: o2 };
    g.settings.owner = false; g.profile.choose(VELA); g.applyCarChoice(); out.pick = facts();
    Math.random = rnd; return out;
  });
  for (const k of ['before', 'after']) { const x = r[k]; console.log(' ', k, JSON.stringify({ ...x, trace: undefined })); }
  console.log('  mid', JSON.stringify(r.mid)); console.log('  pursuit', JSON.stringify(r.pursuit)); console.log('  round it', JSON.stringify([r.gtAfter, r.owned2, r.pick]));
  assert.equal(r.owner, false); assert.deepEqual(r.owned, ['oc_halo']);
  for (const [k, car] of [['before', 'rossini-gt'], ['after', 'vela-e']]) {
    const x = r[k]; assert.equal(x.again, 0, `${k}: the drive does not repeat, so nothing is proved`); assert.equal(x.streets.again, 0);
    assert.deepEqual([x.diff, x.streets.diff, x.pull], [0, 0, 0], `${k}: the Halo changed the drive`); assert.deepEqual(x.fa, x.fb); assert.equal(x.fb.car, car);
    assert.deepEqual([x.off.body, x.off.floats, x.on.body, x.on.shell, x.on.name, x.on.floats], ['', false, 'oc_halo', 'vela-e', 'OC Halo', true]);
    for (const m of ['survival', 'tag']) { assert.deepEqual(x[m].ran, [m, m]); assert.equal(x[m].diff, 0, `${k} ${m}`); assert.deepEqual(x[m].own, x[m].halo); assert.equal(x[m].halo.car, car); assert.equal(x[m].record, car); }
  }
  assert.notEqual(r.before.trace, r.after.trace, 'the two cars drive alike, so nothing is proved');
  assert.ok(r.mid.earned); assert.deepEqual(r.mid.during, r.mid.before, 'a drive changed its car on the road'); assert.equal(r.mid.record, 'rossini-gt'); assert.equal(r.mid.next.car, 'vela-e'); assert.equal(r.mid.nextBody.body, 'oc_halo'); assert.equal(r.mid.record2, 'vela-e');
  assert.equal(r.pursuit.mode, 'survival'); assert.ok(r.pursuit.earned); assert.deepEqual([r.pursuit.during, r.pursuit.after], [r.pursuit.before, r.pursuit.before]); assert.equal(r.pursuit.before.car, 'rossini-gt'); assert.deepEqual([...new Set(r.pursuit.filed)], ['rossini-gt'], 'the board'); assert.equal(r.pursuit.next.car, 'vela-e');
  assert.equal(r.gtAfter.body, ''); assert.equal(r.gtAfter.car, 'rossini-gt');
  assert.deepEqual([r.owned2.gt.body, r.owned2.gt.car, r.owned2.vela.body], ['oc_halo', 'rossini-gt', '']); assert.equal(r.pick.car, 'rossini-gt');
  assert.deepEqual(errors, []); console.log('PASS halo-speed');
} finally { await browser.close(); }
