// Build the game's app build and copy it into the shell: ../dist/top-speed-ultra.html -> www/index.html.
//   node scripts/copy-web.mjs              build (npm run build:ios in ../), then copy
//   node scripts/copy-web.mjs --no-build   copy the build that is already in ../dist (it must be the app build)
// Then `npx cap sync ios` (or `npm run sync`, which does both) puts www/ into the Xcode project.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { unpackPage } from '../../scripts/pack.mjs';

const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = path.dirname(HERE);
const built = path.join(GAME, 'dist', 'top-speed-ultra.html');
const www = path.join(HERE, 'www');

if (!process.argv.includes('--no-build')) {
  console.log('building the app build (npm run build:ios in the game folder)…');
  execFileSync('npm', ['run', 'build:ios'], { cwd: GAME, stdio: 'inherit' });
}
const html = unpackPage(readFileSync(built, 'utf8'));   // (what must not be in it is looked for in the packed scripts too)
// refuse anything but the app build: a web build would bring Stripe, the Google Fonts link and the owner test mark
const problems = [];
if (!html.includes('<title>Top Speed OC: Ultra</title>')) problems.push('it is not the app build (run npm run build:ios in the game folder)');
if (html.includes('data-build="owner-test"')) problems.push('it carries the owner test mark');
if (/fonts\.googleapis\.com/.test(html)) problems.push('it loads fonts from the network');
if (problems.length) { console.error(`copy-web: ${built}: ${problems.join('; ')}`); process.exit(1); }
mkdirSync(www, { recursive: true });
copyFileSync(built, path.join(www, 'index.html'));
console.log(`copy-web: www/index.html (${(statSync(path.join(www, 'index.html')).size / 1048576).toFixed(1)} MB)`);
