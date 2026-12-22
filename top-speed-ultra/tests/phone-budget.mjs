// What the app build costs a phone (PROJECT_OC_APP_STORE.md A16, written up in ios-app/PERF.md). Measures only.
//   node tests/phone-budget.mjs [game.html] [--graphics=retro|low|high|ultra]
// In the test browser (headless Chromium, SwiftShader), at an iPhone's 393 x 852 with touch and DPR 3:
//   - the file: its size and what is inside it (images, audio, scripts and styles, fonts), by data-URI type;
//   - at the menu after boot, and in a Pursuit run after its music has started: the JS heap (after a GC), the audio
//     the page decoded (counted at decodeAudioData: frames x channels x 4 bytes, Web Audio's float32), three.js's
//     renderer.info (geometries, textures, draw calls, triangles) and tests/gpu-mem.mjs's model of the GPU memory.
// A real iPhone's numbers differ (Safari's JavaScriptCore, a tile GPU, iOS counting canvases): this is the budget's
// shape, for choosing cuts, not the phone's memory report.
import { unpackPage } from '../scripts/pack.mjs';
import { chromium } from 'playwright';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gpuMemInit } from './gpu-mem.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const graphics = (process.argv.find((a) => a.startsWith('--graphics=')) ?? '').slice(11);
const MB = (b) => Math.round(b / 1048576 * 10) / 10;

// ---- the file
const page = readFileSync(file, 'utf8'), html = unpackPage(page);   // (pictures inside packed scripts count too: scripts/pack.mjs)
const byType = {};
for (const m of html.matchAll(/data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)/g)) {
  const e = byType[m[1]] ??= { n: 0, b64: 0 };
  e.n++; e.b64 += m[2].length;
}
const inlined = Object.values(byType).reduce((t, e) => t + e.b64, 0);
console.log(`file ${path.basename(file)}: ${MB(statSync(file).size)} MB`);
for (const [t, e] of Object.entries(byType).sort((a, b) => b[1].b64 - a[1].b64)) console.log(`  ${t}: ${e.n} files, ${MB(e.b64)} MB as base64 (${MB(e.b64 * 3 / 4)} MB decoded)`);
console.log(`  code and styles (everything else): ${MB(html.length - inlined)} MB${html.length > page.length ? `, unpacked; packing takes ${MB(html.length - page.length)} MB off the file` : ''}`);

// ---- the page
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
await ctx.addInitScript(gpuMemInit);
await ctx.addInitScript((g) => {
  if (!sessionStorage.getItem('pb')) { sessionStorage.setItem('pb', '1'); if (g) localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, qualityChosen: true, quality: g === 'retro' ? 'low' : g, style: g === 'retro' ? 'retro' : 'standard', adaptive: false })); }
  // count every decoded buffer (Web Audio keeps float32 samples: 4 bytes a frame a channel)
  window.__audio = { n: 0, bytes: 0, secs: 0 };
  const P = (window.BaseAudioContext || window.AudioContext)?.prototype;
  if (P) {
    const orig = P.decodeAudioData;
    P.decodeAudioData = function (data, ok, bad) {
      const note = (b) => { window.__audio.n++; window.__audio.bytes += b.length * b.numberOfChannels * 4; window.__audio.secs += b.duration; return b; };
      const p = orig.call(this, data, ok && ((b) => ok(note(b))), bad);
      return p && typeof p.then === 'function' ? p.then((b) => (ok ? b : note(b))) : p;
    };
  }
}, graphics);
const page = await ctx.newPage(); page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const t0 = Date.now();
await page.goto(pathToFileURL(file).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { timeout: 900000 });
const bootS = (Date.now() - t0) / 1000;
const measure = () => page.evaluate(() => {
  window.gc?.(); window.gc?.();
  const g = window.__game, r = g.renderer, i = r.info, m = performance.memory;
  return { heap: m ? m.usedJSHeapSize : 0, heapTotal: m ? m.totalJSHeapSize : 0, audio: { ...window.__audio }, geometries: i.memory.geometries, textures: i.memory.textures, calls: i.render.calls, tris: i.render.triangles,
    gpu: window.__gpuMem?.snap(6), quality: g.settings.quality, style: g.settings.style, pr: r.getPixelRatio(), size: [r.domElement.width, r.domElement.height] };
});
const show = (label, s) => {
  console.log(`\n${label} (graphics ${s.quality}${s.style === 'retro' ? ' retro' : ''}, pixel ratio ${s.pr}, drawing buffer ${s.size.join(' x ')})`);
  console.log(`  JS heap after GC: ${MB(s.heap)} MB used (${MB(s.heapTotal)} MB reserved)`);
  console.log(`  decoded audio: ${s.audio.n} buffers, ${Math.round(s.audio.secs)} s, ${MB(s.audio.bytes)} MB`);
  console.log(`  three.js: ${s.geometries} geometries, ${s.textures} textures, ${s.calls} draw calls, ${Math.round(s.tris / 1000)}k triangles`);
  if (s.gpu) console.log(`  GPU (model): ${s.gpu.total} MB (textures ${s.gpu.tex}, buffers ${s.gpu.buf}, render targets ${s.gpu.rb}, drawing buffer ${s.gpu.fb}); peak ${s.gpu.peak} MB\n    ${s.gpu.top.join('\n    ')}`);
};
await page.waitForTimeout(3000);
const menu = await measure();
console.log(`\nboot to the menu: ${bootS.toFixed(0)} s here (software rendering on a shared machine: not a phone's time)`);
show('at the menu', menu);
// Pursuit: start from the menu as a player does, past the intro, then wait for its music to be decoded and playing
await page.locator('.mode-cell.pursuit > [role="radio"]').click();
await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
await page.evaluate(() => window.__game.skipIntro?.());
await page.waitForFunction(() => window.__audio.n >= 1, null, { timeout: 300000 }).catch(() => {});
await page.waitForTimeout(8000);
const run = await measure();
show('in a Pursuit run, music playing', run);
console.log(`\nPursuit adds: JS heap ${MB(run.heap - menu.heap)} MB, decoded audio ${MB(run.audio.bytes - menu.audio.bytes)} MB, GPU (model) ${run.gpu && menu.gpu ? Math.round((run.gpu.total - menu.gpu.total) * 10) / 10 : '?'} MB`);
console.log(errors.length ? `page errors: ${errors.slice(0, 3).join(' | ')}` : 'no page errors');
await browser.close();
// A saved setting without qualityChosen is a device guess. Migration replaces it with Retro Low.
// Make an accidental fallback visible to both the reader and CI.
if (graphics) {
  const quality = graphics === 'retro' ? 'low' : graphics, style = graphics === 'retro' ? 'retro' : 'standard';
  for (const sample of [menu, run]) if (sample.quality !== quality || sample.style !== style) {
    throw Error(`Requested ${graphics}, measured ${sample.quality} ${sample.style}`);
  }
}
