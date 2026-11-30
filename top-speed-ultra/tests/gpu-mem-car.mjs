// The OC Hypercar's cost, measured: the code-built car against the GLB car (PROJECT_OC_HYPERCAR.md section 13).
//
//   npm run build && node tests/gpu-mem-car.mjs                     code-built, phone 393 x 852 @3, Retro Low then Ultra
//   node tests/gpu-mem-car.mjs --glb                                the GLB car (?car3d=1), same steps
//   node tests/gpu-mem-car.mjs --glb --device=desktop --only=ultra  a desktop at 1280 x 720, Ultra only
//   node tests/gpu-mem-car.mjs --glb --shots                        also save chase and seat screenshots per step
//   GAME_HTML=path/to.html node tests/gpu-mem-car.mjs               another build
//
// Each step drives the hypercar in Free Drive, then reads: the page's GPU memory by the WebGL call model
// (tests/gpu-mem.mjs: total and peak, MB); and the car alone (PlayerCar.root): triangles, draw calls, geometry bytes
// and its textures as the GPU holds them (RGBA8 with mips). With --glb it waits for the GLB car to be swapped in (or
// reports why it wasn't) and adds the loader's own figures (Game.car3d). The phone steps end with a switch
// Retro Low -> Ultra mid-drive, the suite's own budget check (350 MB peak), with the hypercar in place.
// Prints a table and writes tests/out/gpu-mem-car[-glb]-<device>.json. Exit code 1 when the phone budget is broken
// or the GLB was asked for and didn't come up.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { gpuMemInit } from './gpu-mem.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html');
const OUT = path.join(ROOT, 'tests', 'out');
const arg = (k, d = '') => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const glb = process.argv.includes('--glb'), shots = process.argv.includes('--shots');
const device = arg('device', 'phone'), only = arg('only').split(',').filter(Boolean);
const PHONE_GPU_MB = 350;
if (!existsSync(GAME)) { console.error(`No build at ${GAME}. Run \`npm run build\` first.`); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const launchArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args: launchArgs }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launchArgs }));
const phone = device === 'phone';
const ctx = await browser.newContext(phone
  ? { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }
  : { viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(gpuMemInit);
const RETRO = { quality: 'low', style: 'retro', qualityChosen: true, look: 'ultra' };
const ULTRA = { quality: 'ultra', style: 'standard', adaptive: true, qualityChosen: true, look: 'hd' };
const first = only.length === 1 && only[0] === 'ultra' ? ULTRA : RETRO;
await ctx.addInitScript((s) => {
  localStorage.setItem('tsu.settings', JSON.stringify(s));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-11-30', rounds: [] }));
}, { ...first, v: 6, adaptive: false, owner: true, density: 'light', time: 'day', weather: 'clear', handling: 0.35 });
const page = await ctx.newPage();
page.setDefaultTimeout(900000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const url = pathToFileURL(GAME).href + (glb ? '?car3d=1' : '?car3d=0') + (phone ? '' : '&device=desktop');
await page.goto(url);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
const game = (fn, a) => page.evaluate(fn, a);
const idle = () => page.waitForFunction(() => !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
const frames = (n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

// the car alone: what is under PlayerCar.root and can draw
const carStats = () => game(() => {
  const g = window.__game, root = g.car.root;
  let tris = 0, calls = 0, geo = 0, texBytes = 0, hiddenTris = 0;
  const geos = new Set(), tex = new Set();
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  root.traverse((o) => {
    if (!o.isMesh) return;
    const gm = o.geometry, n = (gm.index ? gm.index.count : gm.attributes.position.count) / 3;
    if (!shown(o)) { hiddenTris += n; return; }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    tris += n; calls += mats.length;
    if (!geos.has(gm)) {
      geos.add(gm);
      const seen = new Set();
      for (const a of [...Object.values(gm.attributes), gm.index]) { const arr = a && (a.data ? a.data.array : a.array); if (arr && !seen.has(arr)) { seen.add(arr); geo += arr.byteLength; } }
    }
    for (const m of mats) for (const k in m) { const t = m[k]; if (t && t.isTexture && t.image && !tex.has(t.source ?? t)) { tex.add(t.source ?? t); const w = t.image.width || 0, h = t.image.height || 0; texBytes += w * h * 4 * (t.generateMipmaps ? 4 / 3 : 1); } }
  });
  const mb = (x) => Math.round((x / 1048576) * 100) / 100;
  return { tris: Math.round(tris), hiddenTris: Math.round(hiddenTris), calls, geoMB: mb(geo), textures: tex.size, texMB: mb(texBytes) };
});
const snap = async (label) => {
  const mem = await game(() => ({ ...window.__gpuMem.snap(), pr: window.__game.renderer.getPixelRatio(), q: window.__game.settings.quality, style: window.__game.settings.style }));
  const car = await carStats();
  const c3 = await game(() => window.__game.car3d ?? null);
  const driving = await game(() => window.__game.driving);
  if (driving !== 'oc-hyper') throw new Error(`the car is ${driving}, not the OC Hypercar`);
  return { label, mem, car, car3d: c3 };
};
// with --glb: wait until the GLB car is in (or the loader has given up and said why)
const settle = async () => {
  if (!glb) return;
  await page.waitForFunction(() => { const c = window.__game.car3d; return !c || c.state === 'live' || c.state === 'failed' || c.state === 'off'; }, null, { timeout: 600000, polling: 500 });
};
const shoot = async (label) => {
  if (!shots) return;
  for (const view of ['chase', 'cockpit']) {
    await game((v) => { const g = window.__game; if (g.setView) g.setView(v); else g.cam = v; }, view);
    await frames(4);
    await page.screenshot({ path: path.join(OUT, `car3d-${glb ? 'glb' : 'code'}-${device}-${label}-${view}.png`) });
  }
  await game(() => { const g = window.__game; if (g.setView) g.setView('chase'); else g.cam = 'chase'; });
};

const rows = [];
try {
  await game(() => { const g = window.__game; g.chooseOwnerCar('oc-hyper'); g.applyCarChoice(); });   // on the menu: the car changes now
  await settle();                                                    // on the menu: the swap's safe moment
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract, null, { timeout: 900000 }); await idle();
  await game(() => window.__game.fastForward(3, { throttle: 0.6 }));
  await frames(3);
  const q0 = first === ULTRA ? 'ultra' : 'retro-low';
  rows.push(await snap(q0)); await shoot(q0);
  if (first !== ULTRA && (!only.length || only.includes('ultra'))) {
    await game((s) => { window.__game.setPaused(true); window.__gpuMem.resetPeak(); window.__updateSettings(s); }, ULTRA);
    await page.waitForSelector('.loadbar', { timeout: 30000 }).catch(() => {});
    await idle(); await settle();
    await game(() => { const g = window.__game; g.setPaused(false); g.fastForward(3, { throttle: 0.6 }); });
    await frames(3);
    rows.push(await snap('ultra (switched mid-drive)')); await shoot('ultra');
    await game((s) => { window.__game.setPaused(true); window.__updateSettings(s); }, RETRO);
    await idle(); await settle(); await game(() => window.__game.setPaused(false)); await frames(3);
    rows.push(await snap('retro-low (back)'));
  }
} finally {
  const file = path.join(OUT, `gpu-mem-car${glb ? '-glb' : ''}-${device}.json`);
  writeFileSync(file, JSON.stringify({ game: GAME, device, glb, rows, errors }, null, 1));
  console.log(`\n${glb ? 'GLB car (?car3d=1)' : 'code-built car'}, ${phone ? 'phone 393 x 852 @3' : 'desktop 1280 x 720'}`);
  for (const r of rows) {
    const c = r.car3d;
    console.log(`  ${r.label.padEnd(28)} GPU ${String(r.mem.total).padStart(6)} MB (peak ${r.mem.peak}, tex ${r.mem.tex}, buf ${r.mem.buf}, pixel ratio ${r.mem.pr}) | car: ${r.car.tris} tris, ${r.car.calls} calls, geometry ${r.car.geoMB} MB, ${r.car.textures} textures ${r.car.texMB} MB` +
      (c ? ` | car3d ${c.state}${c.lod !== undefined && c.lod !== null ? ` lod${c.lod}` : ''}${c.why ? ` (${c.why})` : ''}` : ''));
  }
  if (errors.length) console.log('  page errors: ' + errors.slice(0, 3).join(' | '));
  console.log(`  -> ${file}`);
  await browser.close();
}
const over = phone && rows.some((r) => r.mem.peak > PHONE_GPU_MB);
const missing = glb && rows.some((r) => !r.car3d || r.car3d.state !== 'live');
if (over) console.log(`  FAIL: over the phone's ${PHONE_GPU_MB} MB budget`);
if (missing) console.log('  FAIL: --glb was asked for and the GLB car is not live in every step');
process.exit(over || missing || errors.length ? 1 : 0);
