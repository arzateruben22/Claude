// node mkgame.mjs <out.html>: the game from the same source, bundled by esbuild in a few seconds (a preview page for
// frames while the machine's build slots are busy; the page of record is dist/top-speed-ultra.html from npm run build).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..', '..');   // (this file is control/onfoot/schefller-2026-12-21/scripts/)
const HERE = path.dirname(new URL(import.meta.url).pathname);
const { build } = createRequire(path.join(ROOT, 'package.json'))('esbuild');
const trims = [];
for (const [i, f] of ['src/onfoot/vite.config.ts', 'src/onfoot/vite.sportsbar.config.ts'].entries()) {
  const cfg = await build({ entryPoints: [path.join(ROOT, f)], bundle: true, format: 'esm', platform: 'node', write: false, external: ['vite'], define: { 'import.meta.url': JSON.stringify('file://' + ROOT + '/' + f) } });
  const file = path.join(tmpdir(), `schefller-cfg${i}-${process.pid}.mjs`); writeFileSync(file, cfg.outputFiles[0].text.replace(/^import \{[^}]*\} from "vite";/m, 'const defineConfig = (x) => x;'));
  trims.push((await import(file)).trimSlice());
  rmSync(file, { force: true });
}
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', m4a: 'audio/mp4', glb: 'model/gltf-binary', mp3: 'audio/mpeg', woff2: 'font/woff2' };
const r = await build({
  entryPoints: [path.join(ROOT, 'src/main.tsx')], bundle: true, format: 'esm', write: false, target: 'es2020', outdir: '/x', jsx: 'automatic', resolveExtensions: ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'],
  define: { 'import.meta.env': '{"MODE":"production","PROD":true,"DEV":false,"BASE_URL":"./"}', __PRIVATE_GARAGE__: 'false', __IOS_APP__: 'false', __START_VENUE__: '""', 'process.env.NODE_ENV': '"production"' },
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.m4a': 'dataurl', '.woff2': 'dataurl', '.glb': 'dataurl', '.ttf': 'dataurl', '.woff': 'dataurl' },
  plugins: [{ name: 'vite-ish', setup(b) {
    // exact-case resolution, as the build's resolver does (src/ui has Notices.tsx and notices.ts)
    const dirs = new Map(), has = (f) => { const d = path.dirname(f); if (!dirs.has(d)) { try { dirs.set(d, new Set(readdirSync(d))); } catch { dirs.set(d, new Set()); } } return dirs.get(d).has(path.basename(f)); };
    b.onResolve({ filter: /^\.\.?\/[^?]*$/ }, (a) => {
      if (a.resolveDir.includes('node_modules')) return null;
      const base = path.resolve(a.resolveDir, a.path);
      for (const e of ['', '.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json']) if (has(base + e) && !(e === '' && statSync(base).isDirectory())) return { path: base + e };
      for (const e of ['.ts', '.tsx', '.js']) if (has(path.join(base, 'index' + e))) return { path: path.join(base, 'index' + e) };
      return null;
    });
    b.onResolve({ filter: /\?(raw|inline|url)$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?\w+$/, '')), namespace: a.path.split('?').pop() }));
    b.onLoad({ filter: /.*/, namespace: 'raw' }, (a) => ({ contents: readFileSync(a.path, 'utf8'), loader: 'text' }));
    b.onLoad({ filter: /.*/, namespace: 'inline' }, (a) => ({ contents: readFileSync(a.path, 'utf8'), loader: 'text' }));
    b.onLoad({ filter: /.*/, namespace: 'url' }, (a) => ({ contents: `data:${MIME[a.path.split('.').pop()] ?? 'application/octet-stream'};base64,${readFileSync(a.path).toString('base64')}`, loader: 'text' }));
    b.onLoad({ filter: /src[\\/]data[\\/]anaheim[\\/][\w-]*slice[\w-]*\.json$/ }, (a) => {
      const code = readFileSync(a.path, 'utf8');
      for (const t of trims) { const o = t.transform(code, a.path); if (o) return { contents: o.code, loader: 'json' }; }
      return { contents: code, loader: 'json' };
    });
  } }],
});
let html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
const css = r.outputFiles.filter((f) => f.path.endsWith('.css')).map((f) => f.text).join('\n');
const tag = '<script type="module" src="./src/main.tsx"></script>';
if (!html.includes(tag)) throw new Error('script tag not found');
html = html.replace(tag, () => `<style>${css}</style><script type="module">${js}</script>`);
const out = process.argv[2]; mkdirSync(path.dirname(out), { recursive: true }); writeFileSync(out, html);
console.log(out, Math.round(html.length / 1024), 'KiB', r.warnings.length, 'warnings');
