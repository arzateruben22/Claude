// the artifact page as three files: index.html (style, fonts, the small scripts), game.js (the entry), parts.js (the on-demand chunks),
// and the menu's film beside them (film/<car>-<shot>.webp, from the build's own film folder)
import fs from 'node:fs'; import path from 'node:path';
const [src, out, title] = process.argv.slice(2); let h = fs.readFileSync(src, 'utf8'); fs.mkdirSync(out, { recursive: true });
const open = '<script type="module">', names = ['game.js', 'parts.js'], parts = []; let r = '';
for (;;) { const a = h.indexOf(open); if (a < 0) break; const b = h.indexOf('</script>', a); r += h.slice(0, a); const n = names[parts.length]; if (!n) throw new Error('more module scripts than expected'); parts.push(h.slice(a + open.length, b)); r += `<script type="module" src="./${n}"></script>`; h = h.slice(b + 9); }
r += h; if (parts.length !== 2) throw new Error(`${parts.length} module scripts`);
if (title) r = r.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
if (!/^\s*<!doctype/i.test(r)) r = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n` + r.replace('</style>\n<div id="root"', '</style>\n</head>\n<body>\n<div id="root"') + '</body>\n</html>\n';
if (!r.includes('</head>')) throw new Error('no head end');
fs.writeFileSync(path.join(out, 'index.html'), r); parts.forEach((p, i) => fs.writeFileSync(path.join(out, names[i]), p));
// the menu's film (src/ui/menu/Film.tsx): its pictures are files of their own beside the page, asked for after the menu is up
const film = path.join(path.dirname(src), 'film'), shots = fs.existsSync(film) ? fs.readdirSync(film).filter((f) => f.endsWith('.webp')) : [];
fs.rmSync(path.join(out, 'film'), { recursive: true, force: true });
if (shots.length) { fs.mkdirSync(path.join(out, 'film')); for (const f of shots) fs.copyFileSync(path.join(film, f), path.join(out, 'film', f)); }
for (const f of ['index.html', ...names]) console.log(f, fs.statSync(path.join(out, f)).size);
console.log(`film/ ${shots.length} pictures, ${shots.reduce((n, f) => n + fs.statSync(path.join(film, f)).size, 0)}`);
