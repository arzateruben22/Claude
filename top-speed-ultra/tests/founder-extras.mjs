// The Founders Package's founder extras (owner, 2026-12-15, option A): the package is on sale with no end date; the
// badge, frame and roll come only with a purchase made by FOUNDER_UNTIL (March 31, 2027, 11:59:59 PM Pacific), on the
// device (test checkout, App Store ledger) and on the server (the webhook, by the session's creation time).
// Run: node tests/founder-extras.mjs
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fails++; };
const load = async (entry, defs = {}, ios = false) => {
  const r = await build({ entryPoints: [root + entry], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error',
    define: { 'import.meta.env': JSON.stringify({ VITE_PUBLIC_BUILD: 'false', ...defs }), __IOS_APP__: String(ios), __OUR_TESTS__: 'true', __SAYS_TEST__: 'true' }, external: ['three'] });
  return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
};
const cat = await load('src/store/catalog.ts');
const fp = cat.skuById('founders-package');
const extras = ['badge-founder-26', 'frame-founder-runcard', 'roll-founders'];
ok(cat.FOUNDER_UNTIL === '2027-03-31T23:59:59-07:00', `the founder window ends ${cat.FOUNDER_UNTIL}`);
ok(fp && !fp.window && fp.available && fp.price_cents === 499, 'the Founders Package has no end date, on sale at $4.99');
ok(cat.saleState(fp, Date.parse('2028-06-01T12:00:00Z')).ok, 'still on sale in 2028');
const before = cat.grantsAt(fp, '2027-03-31T23:59:00-07:00'), after = cat.grantsAt(fp, '2027-04-01T00:00:00-07:00');
ok(extras.every((g) => before.includes(g)) && before.length === 8, `bought at 11:59 PM on March 31, 2027: ${before.length} grants, extras included`);
ok(extras.every((g) => !after.includes(g)) && after.length === 5, `bought at midnight on April 1, 2027: ${after.length} grants, no extras`);
// (owner, 2026-12-21: until then the Founder Edition ended at the same moment; now it is a run of 333 with no date)
const fe = cat.skuById('hypercar-founder'), reg = cat.skuById('hypercar-regular');
ok(!fe.window && fe.limit === 333 && cat.saleState(fe, Date.parse('2028-06-01T12:00:00Z')).ok && !reg.window && cat.saleState(reg, Date.parse('2028-06-01T12:00:00Z')).ok, 'the OC Hypercar has no date: 333 Founder Editions, ever, and the regular one, both still on sale in 2028');
const app = await load('src/store/catalog.ts', { VITE_IOS_APP: 'true' }, true);
const afp = app.skuById('founders-package');
ok(afp.grants.includes('no-ads') && app.grantsAt(afp, '2030-01-01T00:00:00Z').includes('no-ads'), 'in the app it turns the ads off, bought any time');
const server = JSON.parse(readFileSync(root + 'server/supabase/functions/_shared/catalog.json', 'utf8'));
const sfp = server.skus.find((s) => s.sku === 'founders-package');
ok(server.founder_until === cat.FOUNDER_UNTIL && !sfp.window && extras.every((g) => sfp.founder_grants.includes(g)), 'the server copy has the same window and founder extras');
const progress = readFileSync(root + 'src/game/progress.ts', 'utf8');
ok(/export const FOUNDERS = \{[^}]*car: 'oc-hyper' \};/.test(progress) && !/until|foundersEnd|2027-03-31/.test(progress.match(/export const FOUNDERS = \{[^}]*\};/)[0] + (progress.match(/hyperCheck\(\) \{[^\n]*\n[^\n]*/)?.[0] ?? '')), "Founders' Road (the free OC Hypercar) has no end date (owner, 2026-12-21); only the paid founder extras keep the window");
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
