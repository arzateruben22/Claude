// Build the game's app build and copy it into the shell: ../dist/top-speed-ultra.html -> www/index.html.
//   node scripts/copy-web.mjs              build (npm run build:ios in ../), then copy
//   node scripts/copy-web.mjs --no-build   copy the build that is already in ../dist (it must be the app build)
// Then `npx cap sync ios` (or `npm run sync`, which does both) puts www/ into the Xcode project.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = path.dirname(HERE);
const built = path.join(GAME, 'dist', 'top-speed-ultra.html');
const www = path.join(HERE, 'www');

// --owner: the owner's own copy for their own iPhone (every car, colour and driver; owner mode on). NEVER for Apple:
// `npm run check` fails on it, and `npm run sync` (no flag) puts the real app build back.
const OWNER = process.argv.includes('--owner');
if (!process.argv.includes('--no-build')) {
  console.log(OWNER ? 'building THE OWNER\'S OWN COPY (not for the App Store)…' : 'building the app build (npm run build:ios in the game folder)…');
  execFileSync('npm', ['run', OWNER ? 'build:ios-owner' : 'build:ios'], { cwd: GAME, stdio: 'inherit' });
}
const html = readFileSync(built, 'utf8');
// refuse anything but the app build: a web build would bring Stripe, the Google Fonts link and the owner test mark
const problems = [];
if (!html.includes('<title>Top Speed OC: Ultra</title>')) problems.push('it is not the app build (run npm run build:ios in the game folder)');
if (!OWNER && html.includes('data-build="owner-test"')) problems.push('it carries the owner test mark');
if (/fonts\.googleapis\.com/.test(html)) problems.push('it loads fonts from the network');
if (problems.length) { console.error(`copy-web: ${built}: ${problems.join('; ')}`); process.exit(1); }
mkdirSync(www, { recursive: true });
// the owner's own copy: the page that opens from disk is never marked by the build, so the mark is put on here
if (OWNER) writeFileSync(path.join(www, 'index.html'), html.includes('data-build="owner-test"') ? html : html.replace('<div id="root"', '<div id="root" data-build="owner-test"'));
else copyFileSync(built, path.join(www, 'index.html'));
console.log(`copy-web: www/index.html (${(statSync(path.join(www, 'index.html')).size / 1048576).toFixed(1)} MB)`);
// the menu's film (../src/ui/menu/Film.tsx): its pictures ride in the app as files beside the page, not inside it, so the page
// the app opens is no larger and starts no slower; the menu asks for them once it is up
const film = path.join(GAME, 'dist', 'film'), shots = existsSync(film) ? readdirSync(film).filter((f) => f.endsWith('.webp')) : [];
rmSync(path.join(www, 'film'), { recursive: true, force: true });
if (shots.length) { mkdirSync(path.join(www, 'film')); for (const f of shots) copyFileSync(path.join(film, f), path.join(www, 'film', f)); }
console.log(`copy-web: www/film/ ${shots.length} pictures (${(shots.reduce((n, f) => n + statSync(path.join(film, f)).size, 0) / 1048576).toFixed(1)} MB)`);
if (OWNER) console.log('\ncopy-web: THIS IS THE OWNER\'S OWN COPY. Do not Archive or upload it. Before uploading run: npm run sync && npm run check\n');
