// Stitch the look study: shell.html + kit.css + screen-<name>.html/.css  ->  index-<name>.html (one screen) or index.html (all).
//   node build.mjs home            one screen, for the agent building it
//   node build.mjs all             every screen that exists
//   node build.mjs all --inline    the same, with fonts and pictures written into the file (one self-contained page)
import { readFileSync, writeFileSync, existsSync, renameSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const want = process.argv[2] || 'all', inline = process.argv.includes('--inline');
const ORDER = ['home', 'garage', 'rewards'];
const names = want === 'all' ? ORDER.filter((n) => existsSync(path.join(here, `screen-${n}.html`))) : [want];
const read = (f) => readFileSync(path.join(here, f), 'utf8');
let html = read('shell.html').replace('/*KIT*/', () => read('kit.css'));
html = html.replace('/*SCREENS-CSS*/', () => names.map((n) => (existsSync(path.join(here, `screen-${n}.css`)) ? read(`screen-${n}.css`) : '')).join('\n'));
html = html.replace('<!--SCREENS-->', () => names.map((n) => read(`screen-${n}.html`)).join('\n'));
if (inline) {
  const MIME = { woff2: 'font/woff2', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };
  const data = (rel) => { const p = path.join(here, rel); if (!existsSync(p)) return null; const ext = rel.split('.').pop().toLowerCase(); return `data:${MIME[ext] || 'application/octet-stream'};base64,${readFileSync(p).toString('base64')}`; };
  html = html.replace(/url\((["']?)((?:fonts|assets)\/[^)"']+)\1\)/g, (m, q, rel) => { const d = data(rel); return d ? `url(${d})` : m; });
  html = html.replace(/(src|href)="((?:fonts|assets)\/[^"]+)"/g, (m, a, rel) => { const d = data(rel); return d ? `${a}="${d}"` : m; });
}
const out = path.join(here, want === 'all' ? 'index.html' : `index-${want}.html`), tmp = out + '.tmp' + process.pid;
writeFileSync(tmp, html); renameSync(tmp, out);
console.log(`${path.basename(out)}: ${names.join(', ')} (${Math.round(html.length / 1024)} KB${inline ? ', inlined' : ''})`);
