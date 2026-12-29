// The seat's settled view and the arms' rig out of a built game, for one driver: what make.py needs to hang a picture's hands on the wheel.
//   npm run build, then: node tools/hands-picture/rig.mjs <dist/top-speed-ultra.html> <work dir> <driver id> [quality: high (default), ultra, low]
// writes <work dir>/<id>-rig.json (the camera, the arms' frame, each bone with the wheel straight) and <work dir>/<id>-sheet.png, the game's own
// picture of that driver's hands in the hands sheet's view (1920 x 1350; the owner's panel lies on it through data/A2.npy).
// The camera is read once it has stopped moving (about 6 s at 62 mph): read sooner, the hands land 8 picture px high and the fingers miss the rim.
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs';
export const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
// (`car`: which car, 'rossini-scarlatta' is the Rovente and its own rim; `body`: a prize body and its cockpit, 'oc_vespera' the thin rim, 'oc_halo' the open grips)
export async function seat(game, id, { quality = 'high', time = 'day', viewport = { width: 1280, height: 900 }, scale = 1.5, handed = null, car = '', body = '' } = {}) {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ARGS });
  const ctx = await b.newContext({ viewport, deviceScaleFactor: scale });
  // (who sits: a cast driver by name; `driver-f` and `driver-m` are the driver before one is chosen; Luna is a locker item, so a test locker that owns her, the way
  // tests/no-new-programs.mjs seats her: the ledger's fields are src/ultra/rules.ts `fresh`)
  const WOMEN = ['luna', 'leila-farahani', 'jas-cruz', 'kate-morgan', 'chadaline', 'driver-f'], who = id.startsWith('driver') ? '' : id;
  await ctx.addInitScript(([who, f, quality, time, handed, car, body]) => {
    localStorage.setItem('tsu.founderReveal', '1');
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: quality === 'low' ? 'low' : quality, style: quality === 'low' ? 'retro' : 'standard', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', time, weather: 'clear', owner: true, packTest: true, character: who, presentation: f ? 'f' : 'm', pursuitMusic: 0 }));
    if (car) localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, car, vehicles: ['rossini-gt', car] }));
    if (who === 'luna' || body) {
      const l = { version: 1, revision: 0, clock: Date.now() - 60000, gems: 0, earned: 0, purchased: 0, styleCredits: 0, owned: [...(who === 'luna' ? ['luna'] : []), ...(body ? [body] : [])], equipped: body ? { body } : {}, history: [], pinned: '', milestones: 0, projects: {}, cases: [], reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [] };
      localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'hands-check', email: '', since: Date.now() })); for (const x of ['oc.ultra.sandbox.v1', 'oc.ultra.sandbox.v1.hands-check']) localStorage.setItem(x, JSON.stringify(l));
      localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' })); localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, year: 1990 }));
    }
    if (handed != null) window.__pictureHands = handed; }, [who, WOMEN.includes(id), quality, time, handed, car, body]);
  const p = await ctx.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 300)));
  await p.goto(pathToFileURL(game).href + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300 });
  await p.evaluate(async () => { await window.__game.start('free', 'I-405 North'); }); await p.waitForTimeout(4500);
  await p.evaluate(() => { const g = window.__game; g.fastForward(0.5, {}, 30); g.phys.vx = 28; window.__F = 0; Object.defineProperty(g.car, 'wheelAngle', { get: () => window.__F, set() {} }); });
  await p.addStyleTag({ content: '.overlay,.hud,.touch,.toasts,.corner{visibility:hidden!important}' });
  // (settled: the view's own numbers the same over two seconds)
  const view = () => p.evaluate(() => { const g = window.__game, c = g.camera, a = g.car.arms; c.updateMatrixWorld(); a.group.updateMatrixWorld(true); const m = c.projectionMatrix.clone().multiply(c.matrixWorldInverse).multiply(a.group.matrixWorld); return Array.from(m.elements); });
  const settle = async () => { for (let i = 0, was = null; i < 12; i++) { await p.waitForTimeout(2000); const now = await view(); if (was && now.every((v, j) => Math.abs(v - was[j]) < 2e-4)) return true; was = now; } return false; };
  await settle();
  // (the hands that came up are that driver's own: said aloud when they are not, so nobody tunes a picture against the wrong arms)
  const sat = await p.evaluate(() => { const g = window.__game; return { who: g.settings.character || 'driver', picture: !!g.car.arms.group.children.find((m) => m.name === 'skin-picture'), car: g.driving, body: g.car.custom ?? '' }; });
  if (sat.who !== (who || 'driver')) console.log(`NOT SEATED: asked for ${id}, the game has ${sat.who}`); console.log(`seated ${sat.who}, ${quality}, picture hands ${sat.picture ? 'on' : 'off'}, car ${sat.car}${sat.body ? ', body ' + sat.body : ''}`); if ((car && sat.car !== car) || (body && sat.body !== body)) console.log(`NOT THE CAR: asked for ${car} ${body}`);
  return { b, p, settle, turn: (rad) => p.evaluate((r) => { window.__F = r; }, rad) };
}
if (process.argv[1]?.endsWith('rig.mjs')) {
  const [game, out, id, quality = 'high'] = process.argv.slice(2), { b, p } = await seat(game, id, { quality });
  const d = await p.evaluate(() => {
    const g = window.__game, c = g.car, a = c.arms, cam = g.camera, o = { id: g.settings.character, wheelAngle: c.wheelAngle, stats: a.stats };
    cam.updateMatrixWorld(); a.group.updateMatrixWorld(true);
    o.proj = cam.projectionMatrix.elements.slice(); o.view = cam.matrixWorldInverse.elements.slice(); o.world = a.group.matrixWorld.elements.slice(); o.fov = cam.fov; o.aspect = cam.aspect;
    const ms = a.group.children.filter((x) => x.isSkinnedMesh), sk = ms[0].skeleton;
    o.bones = sk.bones.map((b, i) => ({ name: b.name, m: b.matrixWorld.elements.slice(), inv: sk.boneInverses[i].elements.slice() }));
    o.meshes = ms.map((m) => [m.name, m.visible, m.geometry.attributes.position.count, Math.round((m.geometry.drawRange.count === Infinity ? m.geometry.index.count : Math.min(m.geometry.index.count, m.geometry.drawRange.count)) / 3)]); o.quality = g.settings.quality + ' ' + g.settings.style;
    return o; });
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/${id}-rig.json`, JSON.stringify(d)); await p.screenshot({ path: `${out}/${id}-sheet.png` });
  console.log(d.id, d.quality, d.wheelAngle, d.fov, d.stats, JSON.stringify(d.meshes), d.bones.map((b) => b.name).join(' '));
  await b.close();
}
