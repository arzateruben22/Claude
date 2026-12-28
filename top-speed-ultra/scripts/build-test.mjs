// The page our own tests drive (npm run build:test; `npm test` runs it first): the same game, plus what no player's page has:
//   the web page: the demo checkout (practice cards, nothing charged), so buying can be tested end to end
//   --app       : the iPhone app's page with our own practice ads, so the ad code can be tested before there is an ad company
// It is built into dist-test/ and copied to dist/top-speed-ultra.html (or dist/app-our-tests.html). dist/artifact.html, the public site
// and the app's own page come from the ordinary builds and never have any of it (src/platform.ts OUR_TESTS; tests/no-test-words.mjs).
// With GAME_HTML set the tests use that page, so nothing is built.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname, app = process.argv.includes('--app'), out = join(root, 'dist-test');
if (process.env.GAME_HTML && !app) { console.log('build-test: GAME_HTML is set, so no build'); process.exit(0); }
const env = { ...process.env, VITE_OUR_TESTS: 'true', VITE_PAYMENTS_LIVE: 'false', VITE_OWNER_TEST_BUILD: 'false', DIST_DIR: out,
  ...(app ? { VITE_IOS_APP: 'true', VITE_PUBLIC_BUILD: 'true' } : { VITE_PUBLIC_BUILD: 'false', VITE_IOS_APP: 'false' }) };
const run = (...a) => execFileSync(process.execPath, a, { cwd: root, env, stdio: 'inherit' });
rmSync(out, { recursive: true, force: true });
run('scripts/levels.mjs');
run('node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-test', '--logLevel', 'warn');
run('scripts/single-file.mjs');
mkdirSync(join(root, 'dist'), { recursive: true });
const page = join(root, 'dist', app ? 'app-our-tests.html' : 'top-speed-ultra.html');
copyFileSync(join(out, 'top-speed-ultra.html'), page);
rmSync(out, { recursive: true, force: true });
console.log(`build-test: ${page}`);
