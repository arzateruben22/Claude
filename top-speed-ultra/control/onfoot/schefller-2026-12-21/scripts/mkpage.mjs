// node mkpage.mjs <out.html>: the walking page from the same source, bundled by esbuild in a second (a preview
// page for frames while the machine's build slots are busy; the page of record is vite's dist/onfoot/index.html).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..', '..');   // (this file is control/onfoot/schefller-2026-12-21/scripts/)
const { build } = createRequire(path.join(ROOT, 'package.json'))('esbuild');
// the build's own slice trim, from its config
const cfg = await build({ entryPoints: [path.join(ROOT, 'src/onfoot/vite.config.ts')], bundle: true, format: 'esm', platform: 'node', write: false, external: ['vite'], define: { 'import.meta.url': JSON.stringify('file://' + ROOT + '/src/onfoot/vite.config.ts') } });
const cfgFile = path.join(tmpdir(), `schefller-cfg-${process.pid}.mjs`); writeFileSync(cfgFile, cfg.outputFiles[0].text.replace(/^import \{[^}]*\} from "vite";/m, 'const defineConfig = (x) => x;'));
const { trimSlice } = await import(cfgFile);
rmSync(cfgFile, { force: true });
const trim = trimSlice();
const r = await build({
  entryPoints: [path.join(ROOT, 'src/onfoot/main.ts')], bundle: true, format: 'esm', write: false, target: 'es2020', minify: false, outdir: '/x',
  define: { 'import.meta.env': '{}' },
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.woff2': 'dataurl', '.ogg': 'dataurl', '.glb': 'dataurl', '.wasm': 'dataurl', '.glsl': 'text' },
  plugins: [{ name: 'slice', setup(b) { b.onLoad({ filter: /src[\\/]data[\\/]anaheim[\\/]slice\.json$/ }, (a) => ({ contents: trim.transform(readFileSync(a.path, 'utf8'), a.path).code, loader: 'json' })); } }],
});
let html = readFileSync(path.join(ROOT, 'src/onfoot/index.html'), 'utf8');
const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
const css = r.outputFiles.filter((f) => f.path.endsWith('.css')).map((f) => f.text).join('\n');
if (!html.includes('<script type="module" src="./main.ts"></script>')) throw new Error('script tag not found');
html = html.replace('<script type="module" src="./main.ts"></script>', () => (css ? `<style>${css}</style>` : '') + `<script type="module">${js}</script>`);
const out = process.argv[2]; mkdirSync(path.dirname(out), { recursive: true }); writeFileSync(out, html);
console.log(out, Math.round(html.length / 1024), 'KiB', r.warnings.length, 'warnings');
