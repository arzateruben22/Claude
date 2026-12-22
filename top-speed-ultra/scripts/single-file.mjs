// After `vite build`: fold the built CSS and JS into one self-contained page.
//   dist/top-speed-ultra.html  a full page you can open straight from disk
//   dist/artifact.html         the same content without the document shell (for hosts that add their own)
// The images Vite emits next to them (the OC wordmark cut-outs and its mask) go in as data URIs, so the page needs
// no other file. Both versions embed the same licensed phone fonts.
// The chunks the game's dynamic imports produce (the on-foot venues, loaded only when you get out of the car) go in
// too, without a file or a blob URL each: every one becomes a function in a second module script, registered by name
// and run on its first import (unpacked first: below); the entry hands its exports to the chunks that import from it (see foldChunks below).
// Packed (scripts/pack.mjs, 2026-12-22: the artifact page may be 16 MiB at most): text that gets smaller goes in as gzip.
//   SINGLE_FILE_PACK=none | chunks | all   nothing, the on-demand chunks, or the entry as well (default: DEFAULT_PACK, the chunks alone here)
//   SINGLE_FILE_OUT=dir                    write the pages there instead of dist/ (tests/single-file-pack.mjs)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv } from 'vite';
import { fontFaces } from './fonts.mjs';
import { pack } from './pack.mjs';

const dist = new URL('../dist/', import.meta.url).pathname;
const DEFAULT_PACK = 'chunks';
const PACK = process.env.SINGLE_FILE_PACK || DEFAULT_PACK, out = process.env.SINGLE_FILE_OUT || dist;
if (!['none', 'chunks', 'all'].includes(PACK)) throw new Error(`single-file: SINGLE_FILE_PACK=${PACK}`);
const assets = join(dist, 'assets');
const files = readdirSync(assets);
// the entry is the script the built index.html loads; every other .js file is a chunk it (or another chunk) imports
const entry = /src="\.\/assets\/([^"]+\.js)"/.exec(readFileSync(join(dist, 'index.html'), 'utf8'))?.[1];
if (!entry || !files.includes(entry)) throw new Error('single-file: no entry script in dist/index.html');
const chunkFiles = files.filter((f) => f.endsWith('.js') && f !== entry);
let js = readFileSync(join(assets, entry), 'utf8');
const chunks = new Map(chunkFiles.map((f) => [f, readFileSync(join(assets, f), 'utf8')]));
let css = files.filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(assets, f), 'utf8')).join('\n');
const MEDIA = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', m4a: 'audio/mp4' };   // (m4a: Pursuit's two tracks, inside their on-demand chunk)
let inlined = 0;
for (const f of files) {
  const type = MEDIA[f.split('.').pop().toLowerCase()];
  if (!type) continue;
  const uri = `data:${type};base64,${readFileSync(join(assets, f)).toString('base64')}`;
  // CSS says url(./name) (it sits in assets/ too); JS says new URL("assets/name", import.meta.url) or "./assets/name".
  // A data URI is absolute, so new URL() hands it back unchanged.
  const ref = new RegExp(`(?:\\./)?(?:assets/)?${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g');
  const size = () => js.length + css.length + [...chunks.values()].reduce((n, c) => n + c.length, 0), before = size();
  js = js.replace(ref, uri); css = css.replace(ref, uri);
  for (const [k, c] of chunks) chunks.set(k, c.replace(ref, uri));
  if (size() === before) throw new Error(`single-file: ${f} is in dist/assets but nothing refers to it`);
  inlined += uri.length;
}
// ------------------------------------------------------------------------------------------- the chunks
// Rollup's ES chunks start with their imports (import{a as b}from"./x.js";) and end with their exports
// (export{c as d};). A chunk is folded into a function that takes its imports as arguments (a destructuring of each
// dependency's exports) and returns its exports; import("./x.js") anywhere becomes globalThis.__tsuChunks.load("x.js").
// The entry runs as the page's module script (packed: put there by start() below); its export statement becomes a hand-over of the same names.
// Each chunk's function is its own scope, inside a module script of its own, so no minified name meets another's.
// A packed chunk's text sits in an inert script element until its first load: read in slices, unpacked by the browser,
// then run as an inline script, the only kind every host of the page allows (no eval, no blob address). Its
// element goes once it has run; a chunk that will not unpack is tried once more half a second later (React.lazy keeps a failure for
// good), and a load that still failed is forgotten, so the next one tries again.
const boot = () => {
  const g = globalThis, d = document, defs = {}, mods = {}, wait = {};
  const el = (n) => d.querySelector(`script[data-pack="${n}"]`);
  // (in slices with a breath between them, but for the entry: a chunk is unpacked while you drive up to its door)
  const breath = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  const text = async (n, hurry) => {
    const all = el(n).textContent, parts = [], STEP = hurry ? all.length : 131072;   // (a multiple of 4: whole groups of base64)
    for (let k = 0; k < all.length; k += STEP) {
      const s = atob(all.slice(k, k + STEP)), b = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
      parts.push(b);
      if (!hurry) await breath();
    }
    return new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  };
  const nonce = d.currentScript && d.currentScript.nonce; let main = null;   // (a host that marks its inline scripts with a nonce: ours carry it on)
  const run = (code, type) => { const s = d.createElement('script'); if (type) s.type = type; if (nonce) s.nonce = nonce; s.textContent = code; d.body.appendChild(s); return s; };
  const define = async (n) => {
    if (!defs[n] && el(n)) {
      run(await text(n)).remove();
      if (!defs[n]) throw new Error('the part ' + n + ' of the game did not start');
      el(n).remove();
    }
    return defs[n] || new Promise((r) => { wait[n] = () => r(defs[n]); });
  };
  const load = async (n) => {
    const c = await define(n).catch(() => new Promise((r) => setTimeout(r, 500)).then(() => define(n))), x = await Promise.all(c.d.map((m) => g.__tsuChunks.load(m))), a = {};
    c.d.forEach((m, i) => { a[m] = x[i]; });
    return c.f(a);
  };
  g.__tsuChunks = {
    set(n, e) { mods[n] = Promise.resolve(e); if (main) { main.remove(); main = null; } },   // (the entry has run: its text can go)
    def(n, deps, f) { defs[n] = { d: deps, f }; const w = wait[n]; if (w) { delete wait[n]; w(); } },
    load(n) { return mods[n] || (mods[n] = load(n).catch((e) => { delete mods[n]; throw e; })); },
    text,
    async start(n) {
      try { const code = await text(n, true); el(n).remove(); main = run(code, 'module'); } catch (e) { this.say('The game could not start. Close it and open it again.'); throw e; }
    },
    say(t) { const p = d.createElement('div'); p.setAttribute('role', 'alert'); p.textContent = t;
      p.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:#030915;color:#eef3f8;font:18px/1.5 -apple-system,system-ui,sans-serif;text-align:center'; d.body.appendChild(p); },
  };
  if (typeof DecompressionStream === 'undefined') g.__tsuChunks.say('This game needs a newer browser. On iPhone or iPad, update to iOS 16.4 or later. On a computer, update your browser.');
};
const REGISTRY = `(${boot})();`;
const dyn = (code) => code.replace(/\bimport\(\s*["']\.\/([^"']+\.js)["']\s*\)/g, (_m, n) => `globalThis.__tsuChunks.load(${JSON.stringify(n)})`);
const specs = (list) => list.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^(\S+)\s+as\s+(\S+)$/.exec(x); return m ? [m[1], m[2]] : [x, x]; });
const exportsOf = (code) => {
  const m = /export\s*\{([^}]*)\}\s*;?\s*$/.exec(code);
  return m ? { body: code.slice(0, m.index), names: specs(m[1]) } : { body: code, names: [] };
};
const handOver = (names) => `{${names.map(([local, out]) => `${JSON.stringify(out)}:${local}`).join(',')}}`;
function foldChunk(name, code) {
  let rest = code, deps = [], pre = [];
  for (;;) {
    rest = rest.replace(/^\s+/, '');
    let m = /^import\s*\{([^}]*)\}\s*from\s*["']\.\/([^"']+)["']\s*;?/.exec(rest);
    if (m) { deps.push(m[2]); pre.push(`const{${specs(m[1]).map(([a, b]) => `${JSON.stringify(a)}:${b}`).join(',')}}=__tsuI[${JSON.stringify(m[2])}];`); rest = rest.slice(m[0].length); continue; }
    m = /^import\s*\*\s*as\s*(\S+)\s*from\s*["']\.\/([^"']+)["']\s*;?/.exec(rest);
    if (m) { deps.push(m[2]); pre.push(`const ${m[1]}=__tsuI[${JSON.stringify(m[2])}];`); rest = rest.slice(m[0].length); continue; }
    m = /^import\s*["']\.\/([^"']+)["']\s*;?/.exec(rest);
    if (m) { deps.push(m[1]); rest = rest.slice(m[0].length); continue; }
    break;
  }
  if (/^\s*import[\s{*"']/.test(rest) || /\bexport\s*\{[^}]*\}\s*from\b/.test(rest)) throw new Error(`single-file: ${name} has an import or re-export this script doesn't fold`);
  const { body, names } = exportsOf(rest);
  for (const d of deps) if (d !== entry && !chunks.has(d)) throw new Error(`single-file: ${name} imports ${d}, which isn't in dist/assets`);
  return `globalThis.__tsuChunks.def(${JSON.stringify(name)},${JSON.stringify(deps)},async function(__tsuI){${pre.join('')}\n${dyn(body)}\nreturn ${handOver(names)};});`;
}
const ent = exportsOf(dyn(js));
js = ent.body + (chunks.size ? `\nglobalThis.__tsuChunks.set(${JSON.stringify(entry)},${handOver(ent.names)});\n` : '');
// a chunk goes in packed where that saves a tenth or more (a track's or a picture's own file does not shrink). Unpacked it
// runs as a classic script: strict as a module is, and with the page's address for import.meta.url, as it was
const tag = (name, text) => `<script type="text/plain" data-pack="${name}">${pack(text)}</script>`;
const plain = [], tight = [];
for (const [n, c] of chunks) {
  // (its function stands in brackets, so the browser compiles it once, now, instead of skimming it first)
  const code = foldChunk(n, c), alone = `"use strict";${code.replace(/\bimport\.meta\.url\b/g, 'document.baseURI').replace(',async function(__tsuI){', ',(async function(__tsuI){').replace(/\}\);$/, '}));')}`;
  if (PACK !== 'none' && !/\bimport\.meta\b/.test(alone) && tag(n, alone).length < code.length * 0.9) tight.push(tag(n, alone)); else plain.push(code);
}
const folded = plain.join('\n');
let chunkKB = 0; for (const c of chunks.values()) chunkKB += c.length / 1024;
const esc = (code) => code.replace(/<\/script/gi, '<\\/script');
const safe = esc(js);
const env = loadEnv('production', new URL('..', import.meta.url).pathname, 'VITE_');
// Keep the single-file game playable from disk without a connection. Reuse the app's Latin subsets from Fontsource (SIL
// Open Font License files alongside each family), folded in (fonts.mjs).
const iosApp = String(env.VITE_IOS_APP ?? '').trim() === 'true';
const appFonts = () => fontFaces((_f, path) => `data:font/woff2;base64,${readFileSync(path).toString('base64')}`).join('\n');
const title = iosApp ? '<title>Top Speed OC: Ultra</title>' : `<title>OC Ultra: Top Speed</title>
<meta name="description" content="First-person sports-car freeway driving in the browser: a live Southern California freeway at speed.">`;
const head = `${title}
<style data-fonts>${appFonts()}</style>
<style>${css}</style>`;
const main = PACK === 'all' ? `${tag(entry, js)}\n<script>typeof DecompressionStream==='undefined'||globalThis.__tsuChunks.start(${JSON.stringify(entry)})</script>` : `<script type="module">${safe}</script>`;
const body = (root) => `${root}
<noscript>${iosApp ? 'Top Speed OC: Ultra' : 'OC Ultra: Top Speed'} is a 3D driving game and needs JavaScript and WebGL.</noscript>
<script>${esc(REGISTRY)}</script>
${tight.length ? `${tight.join('\n')}\n` : ''}${main}${plain.length ? `\n<script type="module">${esc(folded)}</script>` : ''}`;
// The owner's test build: the artifact page (the owner's private test link) opens with owner mode on, every car to
// drive, the OC Hypercar included (src/game/settings.ts ownerTestBuild). Only the artifact page is marked, and never
// when VITE_OWNER_TEST_BUILD is "false" or VITE_PAYMENTS_LIVE is "true" (the store's live switch, .env.example); the
// game also ignores the mark in a live-mode build. The page that opens from disk (and the regression suite) is unmarked.
const ownerTest = String(env.VITE_PAYMENTS_LIVE ?? '').trim() !== 'true' && String(env.VITE_OWNER_TEST_BUILD ?? '').trim() !== 'false';
writeFileSync(join(out, 'artifact.html'), `${head}\n${body(ownerTest ? '<div id="root" data-build="owner-test"></div>' : '<div id="root"></div>')}\n`);
writeFileSync(join(out, 'top-speed-ultra.html'),
  `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${head}\n</head>\n<body>\n${body('<div id="root"></div>')}\n</body>\n</html>\n`);
console.log(`single-file: ${(js.length / 1024).toFixed(0)} KB js (+ ${chunks.size} chunks, ${chunkKB.toFixed(0)} KB, loaded on demand), ${(css.length / 1024).toFixed(1)} KB css, ${(inlined / 1024).toFixed(1)} KB of images inlined; packed: ${PACK === 'none' ? 'nothing' : `${tight.length} chunks${PACK === 'all' ? ' and the entry' : ''}`}; artifact page ${ownerTest ? 'marked as the owner test build (owner mode on)' : 'unmarked'}${iosApp ? '; the iPhone app build (fonts self-hosted)' : ''}`);
