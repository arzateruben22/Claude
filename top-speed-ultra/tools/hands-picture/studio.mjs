// One built game kept open, and any number of drivers, cars and looks shot in it: the game takes minutes to come up on a shared machine, a change of driver seconds.
//   node tools/hands-picture/studio.mjs <dist/top-speed-ultra.html> <jobs dir> [--body=oc_vespera|oc_halo] [--car=rossini-corsa] [--quality=high|ultra|low]
// It waits for jobs: a file <jobs dir>/<name>.job.json, taken in name order; when one is done its log is <name>.done.txt. A file named `quit` ends it.
// A job:  { "id": "luna", "out": "<dir>", "rig": true, "shots": "day-s,day-l35,night-s,phone", "handed": "<dir>/luna-picture.json" | false | null, "car": "vela-e", "tag": "" }
//   rig     writes <out>/<id>-rig.json and <id>-sheet.png as rig.mjs does (the picture's hands left out, as make.py wants them: the arms as the game builds them)
//   shots   as shoot.mjs: <time>-s, <time>-l35 / -r20 (any angle), <time>-knee, -watch, -wave, -push, phone, phone-push; times day, sunset, night; files <out>/<id>-<tag><shot>.png
//   handed  make.py's <id>-picture.json in place of the built data (a new cut without a build); false: the picture's hands left out; null or absent: the built ones
//   car     one of the six cars (the body, if any, stays the one the studio was started with: a body is worn from the locker, which is read as the game comes up)
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import { ARGS } from './rig.mjs';
const [game, jobs, ...flags] = process.argv.slice(2), flag = (n, d) => (flags.find((f) => f.startsWith(`--${n}=`)) ?? `--${n}=${d}`).split('=')[1];
const worn = flag('body', ''), car0 = flag('car', worn === 'oc_halo' ? 'vela-e' : worn === 'oc_vespera' ? 'rossini-corsa' : 'rossini-gt'), quality = flag('quality', 'high');
const WOMEN = ['luna', 'leila-farahani', 'jas-cruz', 'kate-morgan', 'chadaline', 'driver-f'];
fs.mkdirSync(jobs, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ARGS });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 });
await ctx.addInitScript(([quality, worn, car]) => {
  localStorage.setItem('tsu.founderReveal', '1');
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: quality === 'low' ? 'low' : quality, style: quality === 'low' ? 'retro' : 'standard', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', time: 'day', weather: 'clear', owner: true, packTest: true, character: 'chad', presentation: 'm', pursuitMusic: 0 }));
  // (a test locker that owns Luna, a case item, and the body asked for: the ledger's fields are src/ultra/rules.ts `fresh`)
  const l = { version: 1, revision: 0, clock: Date.now() - 60000, gems: 0, earned: 0, purchased: 0, styleCredits: 0, owned: worn ? ['luna', worn] : ['luna'], equipped: worn ? { body: worn } : {}, history: [], pinned: '', milestones: 0, projects: {}, cases: [], reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [] };
  localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'hands-check', email: '', since: Date.now() })); for (const x of ['oc.ultra.sandbox.v1', 'oc.ultra.sandbox.v1.hands-check']) localStorage.setItem(x, JSON.stringify(l));
  localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' })); localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, year: 1990 }));
  localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e', 'oc-hyper', 'rossini-scarlatta'], car })); localStorage.setItem('tsu.ownerCar', car);
  window.__pictureHands = {};
}, [quality, worn, car0]);
const p = await ctx.newPage(); p.setDefaultTimeout(600000); p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 300)));
await p.goto(pathToFileURL(game).href + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300 });
await p.addStyleTag({ content: '.overlay,.hud,.touch,.toasts,.corner{visibility:hidden!important}' });
console.log('the game is up', new Date().toISOString());
const view = () => p.evaluate(() => { const g = window.__game, c = g.camera, a = g.car.arms; c.updateMatrixWorld(); a.group.updateMatrixWorld(true); const m = c.projectionMatrix.clone().multiply(c.matrixWorldInverse).multiply(a.group.matrixWorld); return Array.from(m.elements); });
// (settled: the view's own numbers the same over a second and a half, and the wheel's hub in the middle of the frame: in a bend of the road the view looks into it, a hand's breadth off, and holds there)
const settle = async () => { for (let i = 0, was = null; i < 24; i++) { await p.waitForTimeout(1500); const now = await view(), hub = [0, 1, 3].map((r) => now[r] * -0.37 + now[4 + r] * 0.8 + now[8 + r] * -0.42 + now[12 + r]); if (was && now.every((v, j) => Math.abs(v - was[j]) < 2e-4) && Math.abs(hub[0] / hub[2]) < 0.0015) return true; was = now; } return false; };
let driving = false, time = 'day', car = car0;
const drive = async () => {
  await p.evaluate(async () => { await window.__game.start('free', 'I-405 North'); }); await p.waitForTimeout(4500);
  await p.evaluate(() => { const g = window.__game; g.fastForward(0.5, {}, 30); g.phys.vx = 28; window.__F ??= 0; if (!Object.getOwnPropertyDescriptor(g.car, 'wheelAngle')?.get) Object.defineProperty(g.car, 'wheelAngle', { get: () => window.__F, set() {}, configurable: true }); }); driving = true;
};
const turn = (rad) => p.evaluate((r) => { window.__F = r; }, rad);
const part = (pose, t) => p.evaluate(([pose, t]) => { const c = window.__game.car, a = c.arms; a.__set ??= a.setWheelAngle; a.setWheelAngle = a.__set; c.setPose(pose); if (t == null) return; a.__set(window.__F, 0); for (let i = 0; i < Math.round(t / 0.02); i++) a.__set(window.__F, 0.006); a.setWheelAngle = (r) => a.__set(r, 0); }, [pose, t]);
const cost = () => p.evaluate(() => { const g = window.__game, a = g.car.arms.group; return a.children.filter((m) => m.isMesh).map((m) => [m.name, m.visible, Math.round((m.geometry.drawRange.count === Infinity ? m.geometry.index.count : Math.min(m.geometry.index.count, m.geometry.drawRange.count)) / 3), m.material.map ? m.material.map.image.width + 'x' + m.material.map.image.height : '']); });
async function run(job, log) {
  const id = job.id, who = id.startsWith('driver') ? '' : id, out = job.out, tag = job.tag ?? ''; fs.mkdirSync(out, { recursive: true });
  const data = job.rig || job.handed === false ? false : job.handed ? { [id]: JSON.parse(fs.readFileSync(job.handed, 'utf8')) } : {};
    await p.evaluate(([d]) => { window.__pictureHands = d; }, [data]);
  if (job.car && job.car !== car) { car = job.car; await p.evaluate((c) => window.__game.chooseOwnerCar(c), car); await p.waitForTimeout(1500); driving = false; }
  await p.evaluate(([who, f]) => window.__updateSettings({ character: who, presentation: f ? 'f' : 'm' }), [who, WOMEN.includes(id)]); await p.waitForTimeout(800);
  // (the arms are built when who drives changes; the same driver with a new cut is built again here, PlayerCar.buildHands)
  await p.evaluate(() => { const c = window.__game.car; if (c.cfg) c.buildHands(c.cfg); }); await p.waitForTimeout(600);
  if (!driving || job.restart) await drive(); else await p.evaluate(() => { window.__game.phys.vx = 28; });
  await turn(0); await part('wheel'); let calm = await settle(); if (!calm) { await drive(); calm = await settle(); }
  const sat = await p.evaluate(() => { const g = window.__game, a = g.car.arms.group; return { who: g.settings.character || 'driver', car: g.carId, body: g.bodyOn?.(g.driving) ?? '', picture: !!a.children.find((m) => m.name === 'skin-picture' && m.geometry.index), quality: g.settings.quality + ' ' + g.settings.style }; });
  log(`seated ${sat.who} in ${sat.car}${sat.body ? ' wearing ' + sat.body : ''}, ${sat.quality}, picture hands ${sat.picture ? 'on' : 'off'}${calm ? '' : ' (the view was still moving)'}`); if (sat.who !== (who || 'driver')) log(`NOT SEATED: asked for ${id}`);
  if (job.rig) {
    const d = await p.evaluate(() => {
      const g = window.__game, c = g.car, a = c.arms, cam = g.camera, o = { id: g.settings.character, wheelAngle: c.wheelAngle, stats: a.stats };
      cam.updateMatrixWorld(); a.group.updateMatrixWorld(true);
      o.proj = cam.projectionMatrix.elements.slice(); o.view = cam.matrixWorldInverse.elements.slice(); o.world = a.group.matrixWorld.elements.slice(); o.fov = cam.fov; o.aspect = cam.aspect;
      const ms = a.group.children.filter((x) => x.isSkinnedMesh), sk = ms[0].skeleton;
      o.bones = sk.bones.map((b, i) => ({ name: b.name, m: b.matrixWorld.elements.slice(), inv: sk.boneInverses[i].elements.slice() }));
      // (the driver's own skin as the game paints it, linear: what a bare arm's picture runs out into)
      const skin = ms.find((m) => m.name === 'skin'); o.skin = skin ? [skin.material.color.r, skin.material.color.g, skin.material.color.b] : null; o.albedo = skin?.material.userData.albedo ? skin.material.userData.albedo.toArray() : null;
      o.quality = g.settings.quality + ' ' + g.settings.style; return o; });
    fs.writeFileSync(`${out}/${id}-rig.json`, JSON.stringify(d)); await p.screenshot({ path: `${out}/${id}-sheet.png` }); log('rig written');
  }
  const what = (job.shots ?? '').split(',').filter(Boolean), want = (n) => what.includes(n), snap = async (n, ms = 1200) => { await p.waitForTimeout(ms); await p.screenshot({ path: `${out}/${id}-${tag}${n}.png` }); log('shot ' + n); };
  for (const t of ['day', 'sunset', 'night']) {
    if (!what.some((n) => n.startsWith(t + '-') || (t === 'day' && n.startsWith('phone')))) continue;
    if (t !== time) { time = t; await p.evaluate((t) => window.__updateSettings({ time: t }), t); await p.waitForTimeout(12000); await settle(); }
    if (want(`${t}-s`)) { await snap(`${t}-s`, 400); if (t === 'day') log('cost on the wheel ' + JSON.stringify(await cost())); }
    for (const n of what) { const m = n.match(/^(\w+)-([lr])(\d+)$/); if (m && m[1] === t) { await turn((m[2] === 'l' ? 1 : -1) * +m[3] * Math.PI / 180); await snap(n); } } await turn(0);
    for (const pose of ['knee', 'watch', 'wave', 'push']) if (want(`${t}-${pose}`)) { await part('wheel'); await p.waitForTimeout(900); await part(pose); await snap(`${t}-${pose}`, 2500); if (pose === 'knee' && t === 'day') log('cost, a hand off the wheel ' + JSON.stringify(await cost())); }
    await part('wheel'); await p.waitForTimeout(1200);
    if (t === 'day' && (want('phone') || want('phone-l35') || want('phone-push'))) {
      await p.setViewportSize({ width: 393, height: 852 }); await p.waitForTimeout(5000); if (want('phone')) { await p.screenshot({ path: `${out}/${id}-${tag}phone.png` }); log('shot phone'); }
      if (want('phone-l35')) { await turn(35 * Math.PI / 180); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${id}-${tag}phone-l35.png` }); log('shot phone-l35'); await turn(0); }
      if (want('phone-push')) { await part('push'); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${id}-${tag}phone-push.png` }); log('shot phone-push'); await part('wheel'); await p.waitForTimeout(1200); }
      await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(2500);
    }
  }
  if (time !== 'day' && !job.keepTime) { time = 'day'; await p.evaluate(() => window.__updateSettings({ time: 'day' })); await p.waitForTimeout(8000); }
}
for (;;) {
  if (fs.existsSync(`${jobs}/quit`)) break;
  const next = fs.readdirSync(jobs).filter((f) => f.endsWith('.job.json')).sort()[0];
  if (!next) { await new Promise((r) => setTimeout(r, 700)); continue; }
  const name = next.replace('.job.json', ''), lines = [], log = (s) => { lines.push(s); console.log(name + ': ' + s); }, t0 = Date.now();
  try { await run(JSON.parse(fs.readFileSync(`${jobs}/${next}`, 'utf8')), log); } catch (e) { log('FAILED ' + String(e).slice(0, 400)); }
  log(`took ${Math.round((Date.now() - t0) / 1000)} s`); fs.unlinkSync(`${jobs}/${next}`); fs.writeFileSync(`${jobs}/${name}.done.txt`, lines.join('\n') + '\n');
}
await b.close();
