// npm test runs the installed feature groups. Filter with --only=ultra-wardrobe
// or --check=wardrobe-wallet. The games in these tests use the normal main build.
// Use Node 24 and Playwright Chromium. The cloud and showcase groups install their PGlite fixture on first use;
// offline, install it by hand: npm install --prefix tests/out/r8-db --no-save --ignore-scripts @electric-sql/pglite@0.3.15
// Standalone 8B needs ULTRA_REWARDS_SRC=/path/to/8A/top-speed-ultra/src/ultra.
// Standalone 8E needs ULTRA_ACCOUNTS_SQL=/path/to/8D/top-speed-ultra/server/supabase/migrations/0003_ultra_accounts.sql
// and may reuse 8D's PGlite with R8_DB=/path/to/8D/top-speed-ultra/tests/out/r8-db.
// A combined checkout uses local sources. No service, live account or payment required.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Use an explicit manifest so removing a test fails the group. The route
// sweep also has a full-game camera mode, invoked separately after a build.
const suites = {
  'anaheim-cpu': [
    'activities','alignment','art','buses','canopy','coast','depth','driveways','entrances-data',
    'evening','footprints','forecourts','furniture','gantries','graph','grid-drive','grid-junctions',
    'grid-lanes','grid-lengths','grid-limits','grid-pockets','grid-signs','lamplight','lot-arrival',
    'navigation','neon2','network','probe','resort','routes','rows','shoulders','side-streets','tapers',
    'turnarounds','world',
  ].map(id=>'anaheim-'+id),
  'house': ['house','house-ui','house-walk','onfoot-circle','house-journey'],

  'online-free-drive': ['online-client','online-server','online-roads','online-migrations','online-worker','online-directory','online-capacity','online-cars','online-clients','online-drive-pages'],
  'ultra-rewards': ['ultra-ledger','ultra-events','ultra-rarity','ultra-sim','ultra-preview','ultra-finish','ultra-storeflow','ultra-rewards'],
  'venue-phone': ['venue-resolution','vv-court-geometry','venue-step-memory'],
  'ultra-wardrobe': ['wardrobe','wardrobe-menu','wardrobe-wallet','wardrobe-stage'],
  'ultra-garage': ['ultra-garage','crew-arrival','ultra-garage-render','ultra-garage-frames'],
  'ultra-cloud': ['apple-iap','cloud-client','cloud-delete','cloud-save','cloud-metrics','ultra-accounts','cloud-panel'],
  'ultra-showcase': ['showcase-core','showcase-inventory','showcase-photo','showcase-api','showcase'],
};
const script = id => (id === 'ultra-accounts' ? 'server/supabase/tests/' : 'tests/') + id + '.mjs';
const dbSetup = 'npm install --prefix tests/out/r8-db --no-save --ignore-scripts @electric-sql/pglite@0.3.15';

export async function round8({ root, game, only, group, check }) {
  const has = path => existsSync(resolve(root, path));
  for (const [name, ids] of Object.entries(suites)) {
    // Each PR also runs by itself. If even one script is present (or a group
    // was explicitly requested), a missing sibling is a failure, never a skip.
    if (!only.includes(name) && !ids.some(id => has(script(id)))) continue;
    await group(name, async () => {
      for (const id of ids) await check(script(id), () => {
        if (!has(script(id))) throw Error('Missing ' + script(id) + ' from ' + name);
        const args = [script(id)];
        if (id === 'anaheim-grid-drive') args.push('--cpu','--all-lanes');
        if (id === 'anaheim-activities') args.unshift('--experimental-transform-types');
        if (id === 'venue-step-memory') args.push('--roundtrip','--matrix');
        if (id === 'wardrobe-wallet') {
          const wallet = resolve(root, process.env.ULTRA_REWARDS_SRC || 'src/ultra');
          if (!existsSync(resolve(wallet,'wallet.ts')))
            throw Error('Standalone 8B requires ULTRA_REWARDS_SRC pointing to the 8A src/ultra directory.');
          args.push(wallet);
        }
        if (id === 'ultra-rewards' && has(script('wardrobe')) && has(script('ultra-garage'))) args.push('--integrated');
        if (['cloud-metrics','ultra-accounts','showcase-api','online-migrations'].includes(id)) {
          const db = (id === 'showcase-api' && process.env.R8_DB) || 'tests/out/r8-db';
          const pglite = () => has(resolve(root, db, 'node_modules/@electric-sql/pglite/dist/index.js'));
          // A clean checkout installs the pinned fixture once (npm's registry; tests/out is ignored), so npm test
          // passes without a manual step. Offline, the check fails and names the command (review 2026-12-16).
          if (!pglite() && db === 'tests/out/r8-db') {
            try { execFileSync('npm', dbSetup.split(' ').slice(1), { cwd: root, stdio: 'inherit' }); }
            catch { /* reported below */ }
          }
          if (!pglite())
            throw Error('Missing local PostgreSQL fixture (install failed or offline). Run ' + dbSetup);
          if (id === 'showcase-api' && !has(process.env.ULTRA_ACCOUNTS_SQL || 'server/supabase/migrations/0003_ultra_accounts.sql'))
            throw Error('Standalone 8E requires ULTRA_ACCOUNTS_SQL pointing to 8D’s 0003_ultra_accounts.sql.');
        }
        // A fresh process isolates global mocks, module caches and temporary
        // databases. The regression summary counts any nonzero exit as a failure.
        execFileSync(process.execPath, args, {
          cwd: root, stdio: 'inherit',
          env: { ...process.env, GAME_HTML: game, R8_PROOF_DIR: resolve(root, 'tests/out', name) },
        });
      });
    });
  }
}
