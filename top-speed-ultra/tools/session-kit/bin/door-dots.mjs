// node night3x.mjs <page.html> <out dir> <quality> <dsf> [venue] [car] [w] [h] : on foot at the venue at night, first and third person
import { mkdirSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import { createRequire } from 'node:module'; import { resolve } from 'node:path';
const { chromium } = createRequire('/home/user/Claude/top-speed-ultra/package.json')('playwright');
const [html, out, quality, dsf, venue = 'stoppage', car = 'vela-e', w = '430', h = '932', time = 'night'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const SPOT = { lot57: [880, 58, 1], stoppage: [745, 152, 1] }[venue];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf, isMobile: true, hasTouch: true });
const T = Date.now(), say = (s) => console.log(((Date.now() - T) / 1000).toFixed(0) + ' s', s);
p.setDefaultTimeout(900000); p.on('pageerror', (e) => say('page error ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') say('console error ' + m.text().slice(0, 200)); });
await p.addInitScript(({ car, quality, time }) => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality, style: quality === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, owner: true, graphicsCheck: 'done', start: 'Anaheim: Harbor Blvd', density: 'moderate', time, weather: 'clear' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  localStorage.setItem('tsu.ownerCar', car);
}, { car, quality, time });
await p.goto(pathToFileURL(resolve(html)).href);
await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 }); say('menu');
await p.getByRole('radio', { name: /Free Drive/ }).click();
await p.getByRole('button', { name: 'Start run', exact: true }).click();
await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'), null, { timeout: 900000 }); say('driving');
await p.evaluate(async ({ link, s, lane }) => {
  const g = window.__game; await g.warmIdle(); g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
  g.placeCar(g.city.graph.links[link].path(), s, lane, 3); g.stream(300); g.fastForward(.55, { steer: .22 }); g.input.clear(); g.stream(300);
  for (let i = 0; i < 60 && g.phys.vx > 1.95; i++) g.fastForward(.02, { brake: .5 }); g.input.clear();
}, { link: SPOT[0], s: SPOT[1], lane: SPOT[2] });
await p.waitForSelector('.venue-prompt:not(.street-prompt)'); await p.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
await p.waitForSelector('.venue-park .getout'); await p.waitForFunction(() => window.__onfoot, null, { timeout: 900000, polling: 1000 }); say('parked');

await p.evaluate(() => {
  const g = window.__game; window.res = {}; document.querySelector('.venue-park .getout').click();
  const c = g.crossing, W = 430, H = 932, shot = (cv) => { const k = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, W, H); return [k, x.getImageData(0, 0, W, H).data]; };
  const whites = (d) => { let n = 0; for (let j = 0; j < d.length; j += 4) if (d[j] > 250 && d[j + 1] > 250 && d[j + 2] > 250) n++; return n; };
  // isolated: a white pixel whose 6-away neighbours are dark
  const dots = (d) => { let n = 0; const at = []; for (let y = 6; y < H - 6; y++) for (let x = 6; x < W - 6; x++) { const q = (X, Y) => { const j = (Y * W + X) * 4; return Math.min(d[j], d[j + 1], d[j + 2]); }; if (q(x, y) > 235 && [q(x, y - 5), q(x, y + 5)].every((v) => v < 110)) { n++; if (at.length < 3) at.push([x, y]); } } return [n, whites(d), at]; };
  const walk = c.walk; let done = false;
  c.walk = function (eye, door, dt) {
    if (!done && this.progress >= 0.54 - 1e-6 && !this.returning) {
      done = true; const R = window.res, cv = g.renderer.domElement;

      const again = () => { g.composer.render(0); if (g.composer.readBuffer !== g.composer.renderTarget1) g.composer.swapBuffers(); return shot(cv); };
      R.mats = []; const T = (n, on, off) => { on(); const [kk, e] = again(); off(); R.mats.push([n, dots(e)]); };
      const x0 = g.camera.position.x; let k, d, n = 0, most = 0; for (; n < 24; n++) { g.camera.position.x = x0 + n * 0.0007; g.camera.updateMatrixWorld(); [k, d] = again(); most = Math.max(most, dots(d)[0]); } R.most = [most];
      R.nudge = n; R.plain = dots(d); R.plainPng = k.toDataURL();
      const cs = new Set(); g.car.root.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (m.name === 'carbon') cs.add(m); });
      const m0 = [...cs][0], obc = m0.onBeforeCompile, key = m0.customProgramCacheKey.bind(m0);
      const P = { nothing: 'false', nan: 'any(isnan(outgoingLight))', inf: 'any(isinf(outgoingLight))', neg: 'any(lessThan(outgoingLight,vec3(-0.01)))', big1000: 'any(greaterThan(outgoingLight,vec3(1000.0)))', big3: 'any(greaterThan(outgoingLight,vec3(3.0)))', nanNormal: 'any(isnan(normal))', tan0: '!(dot(tbn[0],tbn[0])>0.25)', bit0: '!(dot(tbn[1],tbn[1])>0.25)',
        dirSpecNan: 'any(isnan(reflectedLight.directSpecular))||any(isinf(reflectedLight.directSpecular))', dirSpecBig: 'any(greaterThan(reflectedLight.directSpecular,vec3(3.0)))', indSpecNan: 'any(isnan(reflectedLight.indirectSpecular))||any(isinf(reflectedLight.indirectSpecular))', indSpecBig: 'any(greaterThan(reflectedLight.indirectSpecular,vec3(3.0)))',
        dirDiff: '!(reflectedLight.directDiffuse.g<3.0)', indDiff: '!(reflectedLight.indirectDiffuse.g<3.0)', coat: '!(clearcoatSpecularDirect.g+clearcoatSpecularIndirect.g<3.0)', albedo: '!(abs(diffuseColor.g)<3.0)', emissive: '!(abs(totalEmissiveRadiance.g)<3.0)', all: 'true' };
      for (const [n, c] of Object.entries({ nan: P.nan })) T(n, () => { m0.onBeforeCompile = function (sh, r) { obc.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'if (' + c + ') outgoingLight = vec3(0.0);\n#include <opaque_fragment>'); if (n === 'nothing') R.frag = sh.fragmentShader; }; m0.customProgramCacheKey = () => key() + n; m0.needsUpdate = true; }, () => { m0.onBeforeCompile = obc; m0.customProgramCacheKey = key; m0.needsUpdate = true; });
      R.passes = g.composer.passes.map((x) => [x.constructor.name, x.enabled]);
      for (const x of g.composer.passes) if (x.enabled && x !== g.composer.passes[0] && x !== g.composer.passes.at(-1)) T('pass off ' + x.constructor.name, () => (x.enabled = false), () => (x.enabled = true));
      g.camera.position.x = x0; g.camera.updateMatrixWorld();
      again();
    }
    return walk.call(this, eye, door, dt);
  };
  const drawn = c.drawn; let w = false; c.drawn = function () { if (!w && !this.returning && this.presented) { w = true; const [k, d] = shot(document.getElementById('view')); window.res.walk = dots(d); window.res.walkPng = k.toDataURL(); } return drawn.call(this); };
});
await p.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase === 'foot', null, { polling: 500 });
const R = await p.evaluate(() => window.res); const { writeFileSync } = await import('node:fs'); if (R.frag) { writeFileSync(`${out}/frag.glsl`, R.frag); delete R.frag; }
for (const k of ['drivePng', 'plainPng', 'walkPng']) if (R[k]) { writeFileSync(`${out}/${k}.png`, Buffer.from(R[k].split(',')[1], 'base64')); delete R[k]; }
for (const [k, v] of Object.entries(R)) if (k !== 'mats' && R[k]) say(k + ' ' + JSON.stringify(v)); for (const m of R.mats ?? []) say('hide ' + JSON.stringify(m));
await b.close();
