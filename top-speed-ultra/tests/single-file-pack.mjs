// node tests/single-file-pack.mjs   (after npm run build; it folds dist/assets again, both ways, into a temporary folder)
// The single-file page's packed scripts (scripts/single-file.mjs, scripts/pack.mjs): every one unpacks to its exact
// original, in node and in the browser's own DecompressionStream; every on-demand chunk of the packed page loads; a chunk
// that fails to load is tried again; a browser without DecompressionStream says so instead of a blank page.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { packed, unpackPage } from '../scripts/pack.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), TMP = mkdtempSync(path.join(tmpdir(), 'tsu-pack-'));
const sha = (t) => createHash('sha256').update(t).digest('hex');
let browser, n = 0; const ok = (text) => { n++; console.log('OK  ', text); };
try {
  const page = (mode) => { const dir = path.join(TMP, mode); execFileSync('mkdir', ['-p', dir]); execFileSync('node', ['scripts/single-file.mjs'], { cwd: ROOT, env: { ...process.env, SINGLE_FILE_PACK: mode, SINGLE_FILE_OUT: dir } }); return path.join(dir, 'top-speed-ultra.html'); };
  const plain = readFileSync(page('none'), 'utf8'), file = page('all'), tight = readFileSync(file, 'utf8'), P = packed(tight);
  assert.equal(packed(plain).size, 0);
  // the originals, from the page that packs nothing: its module script is the entry, then the chunks' functions, a def() each
  const scripts = [...plain.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1].replace(/<\\\/script/gi, '</script'));
  assert.equal(scripts.length, 2);
  const defs = new Map(scripts[1].split(/\n(?=globalThis\.__tsuChunks\.def\()/).map((c) => [/^globalThis\.__tsuChunks\.def\("([^"]+)"/.exec(c)[1], c]));
  let raw = 0;
  for (const [name, text] of P) {
    const was = defs.get(name), slash = (t) => t.replace(/<\\\/script/gi, '</script');   // (the plain page alone has to escape </script)
    if (was) assert.equal(slash(text), '"use strict";' + was.trimEnd().replace(/\bimport\.meta\.url\b/g, 'document.baseURI').replace(',async function(__tsuI){', ',(async function(__tsuI){').replace(/\}\);$/, '}));'), name);
    else assert.equal(slash(text), scripts[0], name);
    raw += text.length;
  }
  assert.equal([...P.keys()].filter((k) => !defs.has(k)).length, 1, 'the entry is packed, once');
  ok(`${P.size} packed scripts are their originals to the letter (${(raw / 1e6).toFixed(2)} MB of text; the page ${(plain.length / 1e6).toFixed(2)} to ${(tight.length / 1e6).toFixed(2)} MB)`);
  assert.ok(unpackPage(tight).length > plain.length * 0.98);
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
  const open = async (init, src = file) => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => errors.push(String(e))); if (init) await p.addInitScript(init); await p.goto(pathToFileURL(src).href); return { p, ctx, errors }; };

  // the page alone, the entry not started: the browser's unpacking against node's
  const held = path.join(TMP, 'held.html'); writeFileSync(held, tight.replace(/<script>typeof DecompressionStream[^<]*<\/script>/, ''));
  { const { p, ctx } = await open(null, held);
    const got = await p.evaluate(async (names) => Object.fromEntries(await Promise.all(names.map(async (k) => [k, [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(await __tsuChunks.text(k))))].map((b) => b.toString(16).padStart(2, '0')).join('')]))), [...P.keys()]);
    for (const [k, t] of P) assert.equal(got[k], sha(t), `${k} in the browser`);
    ok('the browser unpacks each to the same bytes'); await ctx.close(); }

  { const { p, ctx, errors } = await open();
    await p.waitForFunction(() => window.__game && document.querySelector('.overlay.menu'), null, { timeout: 600000, polling: 250 });
    const r = await p.evaluate(async (names) => { const C = window.__tsuChunks, out = { kept: [], bad: [] }; for (const n of names) { try { if (!(await C.load(n))) out.bad.push(n); } catch (e) { out.bad.push(n + ' ' + e); } if (document.querySelector(`script[data-pack="${n}"]`)) out.kept.push(n); } return out; }, [...defs.keys()]);
    assert.deepEqual(r, { kept: [], bad: [] }); assert.deepEqual(errors, []);
    ok(`the menu comes up and all ${defs.size} chunks load; a packed text goes once it has run`); await ctx.close(); }

  // a load that fails: reported to whoever asked, then tried again
  { const { p, ctx } = await open(() => { const D = window.DecompressionStream; window.__fail = false; window.DecompressionStream = function (f) { if (window.__fail) throw new Error('no memory'); return new D(f); }; });
    await p.waitForFunction(() => window.__game, null, { timeout: 600000, polling: 250 });
    const r = await p.evaluate(async (n) => { const C = window.__tsuChunks; window.__fail = true; const a = await C.load(n).then(() => 'loaded', (e) => e.message); window.__fail = false; return [a, typeof await C.load(n)]; }, [...P.keys()].find((k) => k.startsWith('castStage')) ?? [...defs.keys()].find((k) => P.has(k)));
    assert.deepEqual(r, ['no memory', 'object']); ok('a chunk that fails to load twice says so and loads on the next try');
    const once = await p.evaluate(async (n) => { const C = window.__tsuChunks; window.__fail = true; setTimeout(() => { window.__fail = false; }, 200); return typeof await C.load(n); }, [...P.keys()].find((k) => k.startsWith('main-')));
    assert.equal(once, 'object'); ok('one that fails once is tried again by itself'); await ctx.close(); }

  // as an artifact is shown: in a sandboxed frame, inline scripts and nothing else (no eval, no blob scripts, no other host)
  { const strict = path.join(TMP, 'strict.html'), frame = path.join(TMP, 'frame.html');
    writeFileSync(strict, tight.replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src data: blob:; worker-src blob:">`));
    writeFileSync(frame, '<iframe sandbox="allow-scripts allow-same-origin" src="strict.html" style="width:390px;height:844px;border:0"></iframe>');
    const { p, ctx } = await open(() => { window.__csp = []; addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); }, frame);
    const f = p.frames().find((x) => x.url().endsWith('strict.html')); assert.ok(f, 'the frame');
    await f.waitForFunction(() => window.__game && document.querySelector('.overlay.menu'), null, { timeout: 600000, polling: 250 });
    const r = await f.evaluate(async (names) => { for (const n of names) await window.__tsuChunks.load(n); return window.__csp.filter((x) => /script/.test(x)); }, [...defs.keys()]);
    assert.deepEqual(r, []); ok('under a strict content policy, in a sandboxed frame: the menu and every chunk, no script refused'); await ctx.close(); }

  { const { p, ctx, errors } = await open(() => { delete window.DecompressionStream; });
    const t = await p.locator('[role=alert]').textContent({ timeout: 30000 }); assert.match(t, /iOS 16\.4/); assert.deepEqual(errors, []);
    ok(`no DecompressionStream: "${t}"`); await ctx.close(); }
  console.log(`${n} passed`);
} finally { await browser?.close(); rmSync(TMP, { recursive: true, force: true }); }
