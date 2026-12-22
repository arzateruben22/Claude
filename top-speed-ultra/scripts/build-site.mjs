// The public website (PROJECT_OC_WEBSITE.md; LAUNCH_90 F4): `npm run site` builds the game's public build and
// assembles dist/site/, a folder of static files for GitHub Pages or Cloudflare Pages:
//   index.html                the game (dist/top-speed-ultra.html from `npm run build:public`, plus the site's head:
//                             share card meta, the web manifest, icons, and the fonts served from this site)
//   privacy.html, support.html  site/ (the web game and the iPhone app; TODO markers for the owner's contact details)
//   404.html, robots.txt, manifest.webmanifest, .nojekyll, build.json (which commit is live: the rollback drill)
//   fonts/                    the game's four families, self-hosted (ios-app/fonts, SIL OFL), so the page asks no other
//                             company for anything
//   og-image.jpg, icon-*.png, apple-touch-icon.png   site/ (scripts/site-images.py)
//   CNAME                     only with --domain=play.example.com
//   app-ads.txt               only with --admob-pub=pub-0000000000000000 (the owner's AdMob publisher id; none yet)
// Options:
//   --skip-build              use the build already in dist/ (it must be the public site build: this script checks)
//   --url=https://x.github.io/ocultra/   the site's public address: makes og:url/og:image absolute (link previews on
//                             Facebook, iMessage and X want absolute image URLs) and adds the sitemap line to robots.txt
//   --domain=…  --admob-pub=…  as above
// The build runs with VITE_OWNER_TEST_BUILD=false VITE_PUBLIC_BUILD=true (npm run build:public: owner mode off, test
// switches hidden, the store a "coming soon" preview) and VITE_SITE_LINKS=true (Settings' foot links privacy and
// support). It refuses a live-payments build (VITE_PAYMENTS_LIVE=true): the store stays in test mode until the owner
// says live. Note: it rebuilds dist/, so run `npm run build` again before republishing dist/artifact.html.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const OUT = join(DIST, 'site');
const SRC = join(ROOT, 'site');
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3).trim() || '';
const flag = (name) => process.argv.includes(`--${name}`);
const die = (msg) => { console.error(`build-site: ${msg}`); process.exit(1); };

let url = arg('url');
if (url) { try { const u = new URL(url); if (u.protocol !== 'https:') throw 0; url = u.href.endsWith('/') ? u.href : `${u.href}/`; } catch { die(`--url must be an https:// address, not "${url}"`); } }
const domain = arg('domain');
if (domain && !/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(domain)) die(`--domain "${domain}" is not a host name (no https://, no path)`);
const admobPub = arg('admob-pub');
if (admobPub && !/^pub-\d{16}$/.test(admobPub)) die(`--admob-pub must look like pub-1234567890123456 (AdMob > Settings > Account information), not "${admobPub}"`);

// ------------------------------------------------------------------------------------------- 1. the public build
if (String(process.env.VITE_PAYMENTS_LIVE ?? '').trim() === 'true') die('VITE_PAYMENTS_LIVE=true: the public site stays in test mode until the owner says live (CLAUDE.md)');
if (!flag('skip-build')) {
  console.log('build-site: npm run build:public (with VITE_SITE_LINKS=true) …');
  execSync('npm run build:public', { cwd: ROOT, stdio: 'inherit', env: { ...process.env, VITE_SITE_LINKS: 'true', VITE_OWNER_TEST_BUILD: 'false', VITE_PUBLIC_BUILD: 'true' } });
}
const gamePath = join(DIST, 'top-speed-ultra.html');
if (!existsSync(gamePath)) die('dist/top-speed-ultra.html is missing: run without --skip-build');
let game = readFileSync(gamePath, 'utf8');
// the build must be the public site build: the Settings links are in, and the owner-test switch is out
if (!/VITE_SITE_LINKS"?:\s*"true"/.test(game)) die('dist/ is not a site build (no Settings privacy/support links): run without --skip-build');
if (game.includes('data-build="owner-test"')) die('dist/ is an owner test build: run without --skip-build');

// ------------------------------------------------------------------------------------------- 2. the site's head
const TITLE = 'OC Ultra';
const DESC = 'Drive Orange County\'s real freeways from the driver\'s seat. A free first-person driving game for your phone and browser.';
const abs = (p) => (url ? new URL(p, url).href : p);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const FAMILIES = { 'big-shoulders-display': 'Big Shoulders Display', 'chakra-petch': 'Chakra Petch', inter: 'Inter', 'jetbrains-mono': 'JetBrains Mono', 'saira-semi-condensed': 'Saira Semi Condensed' };
const fontDir = join(ROOT, 'ios-app', 'fonts');
const fontFiles = readdirSync(fontDir).filter((f) => f.endsWith('.woff2')).sort();
const faces = fontFiles.map((f) => {
  const m = /^(.+)-latin-(\d+|wght)-normal\.woff2$/.exec(f);
  if (!m || !FAMILIES[m[1]]) die(`ios-app/fonts/${f} is not a font this script knows`);
  return `@font-face{font-family:'${FAMILIES[m[1]]}';font-style:normal;font-display:swap;font-weight:${m[2] === 'wght' ? '100 900' : m[2]};src:url(fonts/${f}) format('woff2')}`;
});
const head = `<title>${TITLE}</title>
<meta name="description" content="${esc(DESC)}">
<meta name="theme-color" content="#030915">
<meta name="color-scheme" content="dark">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="manifest" href="manifest.webmanifest">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${TITLE}">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
${url ? `<link rel="canonical" href="${esc(url)}">\n` : ''}<meta property="og:type" content="website">
<meta property="og:site_name" content="${TITLE}">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${esc(DESC)}">
${url ? `<meta property="og:url" content="${esc(url)}">\n` : ''}<meta property="og:image" content="${esc(abs('og-image.jpg'))}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A red coupe at 99 mph on an Orange County freeway, seen from behind, with the game's speed readout and touch controls">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${TITLE}">
<meta name="twitter:description" content="${esc(DESC)}">
<meta name="twitter:image" content="${esc(abs('og-image.jpg'))}">
<style>${faces.join('\n')}</style>`;
// the build's head runs from <title> to the Google Fonts stylesheet link; everything after it (the game's CSS) stays
const headRe = /<title>[^<]*<\/title>[\s\S]*?<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2[^"]*">/;
if (!headRe.test(game)) die('the build\'s <head> changed (no <title> … Google Fonts link): update build-site.mjs');
game = game.replace(headRe, () => head);
if (/fonts\.(googleapis|gstatic)\.com/.test(game)) die('the page still refers to Google Fonts after the head swap');

// ------------------------------------------------------------------------------------------- 3. assemble dist/site
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'fonts'), { recursive: true });
writeFileSync(join(OUT, 'index.html'), game);
for (const f of ['privacy.html', 'support.html', 'og-image.jpg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
  if (!existsSync(join(SRC, f))) die(`site/${f} is missing (images: python3 scripts/site-images.py)`);
  cpSync(join(SRC, f), join(OUT, f));
}
for (const f of readdirSync(fontDir).filter((f) => f.endsWith('.woff2') || f.endsWith('-OFL.txt'))) cpSync(join(fontDir, f), join(OUT, 'fonts', f));
writeFileSync(join(OUT, '.nojekyll'), '');   // GitHub Pages: serve the files as they are, no Jekyll pass
writeFileSync(join(OUT, 'manifest.webmanifest'), `${JSON.stringify({
  name: 'OC Ultra', short_name: 'OC Ultra', description: DESC, id: './', start_url: './', scope: './',
  display: 'fullscreen', orientation: 'any', background_color: '#030915', theme_color: '#030915',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2)}\n`);
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n${url ? `Sitemap: ${new URL('sitemap.txt', url).href}\n` : ''}`);
if (url) writeFileSync(join(OUT, 'sitemap.txt'), ['', 'privacy.html', 'support.html'].map((p) => new URL(p, url).href).join('\n') + '\n');
// GitHub Pages serves 404.html for any missing path. Its links are relative, so from a deeper missing path (…/a/b) they
// can miss; with --url they are absolute.
const home = url || './';
writeFileSync(join(OUT, '404.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Not found · OC Ultra</title>
<meta name="robots" content="noindex">
<link rel="icon" href="${esc(abs('icon-192.png'))}">
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #030915; color: #eef3f8; font: 17px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; text-align: center; }
  main { padding: 32px 20px; max-width: 520px; }
  h1 { font-size: 28px; margin: 0 0 8px; } p { color: #b5c0cc; }
  a { color: #fd9123; display: inline-block; min-height: 44px; line-height: 44px; margin: 0 10px; }
  a:focus-visible { outline: 2px solid #fd9123; outline-offset: 2px; }
</style>
</head>
<body>
<main>
<h1>Wrong exit.</h1>
<p>There's nothing at this address. The freeway is this way:</p>
<p><a href="${esc(home)}">Play OC Ultra</a><a href="${esc(abs('support.html'))}">Support</a><a href="${esc(abs('privacy.html'))}">Privacy</a></p>
</main>
</body>
</html>
`);
if (domain) writeFileSync(join(OUT, 'CNAME'), `${domain}\n`);
// app-ads.txt (PROJECT_OC_ADS.md part 5): only with the owner's real AdMob publisher id; never a placeholder id
if (admobPub) writeFileSync(join(OUT, 'app-ads.txt'), `google.com, ${admobPub}, DIRECT, f08c47fec0942fa0\n`);
let commit = 'unknown', dirty = false;
try { commit = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim(); dirty = execSync('git status --porcelain -- src site scripts ios-app/fonts', { cwd: ROOT }).toString().trim() !== ''; } catch { /* not a checkout */ }
writeFileSync(join(OUT, 'build.json'), `${JSON.stringify({ game: 'OC Ultra', source: commit + (dirty ? '+local-changes' : ''), built: new Date().toISOString(), store: 'preview (test mode, nothing can be bought)' }, null, 2)}\n`);

// ------------------------------------------------------------------------------------------- 4. sizes vs host limits
const MiB = 1024 * 1024;
const LIMITS = { pagesSite: 1024 * MiB, pagesFile: 100 * MiB, cfFile: 25 * MiB, cfFiles: 20000 };
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); const s = statSync(p); if (s.isDirectory()) walk(p); else files.push([relative(OUT, p), s.size]); } };
walk(OUT);
files.sort((a, b) => b[1] - a[1]);
const total = files.reduce((n, [, s]) => n + s, 0);
const kb = (n) => (n >= MiB ? `${(n / MiB).toFixed(2)} MiB` : `${(n / 1024).toFixed(1)} KiB`);
console.log(`\nbuild-site: dist/site/ (${files.length} files, ${kb(total)}; source ${commit}${dirty ? ' with local changes' : ''})`);
for (const [f, s] of files) console.log(`  ${kb(s).padStart(11)}  ${f}`);
const problems = [];
if (total > LIMITS.pagesSite) problems.push(`the site is ${kb(total)}, over GitHub Pages' 1 GB`);
if (files.length > LIMITS.cfFiles) problems.push(`${files.length} files, over Cloudflare Pages' 20,000`);
for (const [f, s] of files) {
  if (s > LIMITS.pagesFile) problems.push(`${f} is ${kb(s)}, over GitHub's 100 MB per file`);
  else if (s > LIMITS.cfFile) problems.push(`${f} is ${kb(s)}, over Cloudflare Pages' 25 MiB per file`);
}
const big = files[0];
console.log(`limits: GitHub Pages 1 GB site / 100 MB per file; Cloudflare Pages 25 MiB per file, 20,000 files. Largest file ${big[0]} ${kb(big[1])} (${Math.round(big[1] / LIMITS.cfFile * 100)}% of Cloudflare's per-file limit).`);
console.log(`app-ads.txt: ${admobPub ? 'written' : 'left out (no AdMob publisher id yet: npm run site -- --admob-pub=pub-…)'}; CNAME: ${domain ? domain : 'left out (no domain yet)'}; share links: ${url ? 'absolute' : 'relative (add --url=https://… once the address is known)'}`);
if (problems.length) die(problems.join('; '));
console.log('note: dist/artifact.html and dist/top-speed-ultra.html are now the public build; run `npm run build` before republishing the owner\'s test artifact.');
