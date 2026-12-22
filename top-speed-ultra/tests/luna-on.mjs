// Runs any Node test with Luna's switch on, without touching the source: the game's and the server's rules.ts load with
// `on:false` read as `on:true`. The switch itself stays in src/ultra/rules.ts (LUNA).
//   node --import ./tests/luna-on.mjs --experimental-strip-types --no-warnings --test tests/tempesta-cases.mjs
import { registerHooks } from 'node:module';
export function lunaOn(source) {
  const out = source.replace(/(export const LUNA = \{[^}]*\bon:)(false|true)( \};)/, '$1true$3');
  if (!/export const LUNA = \{[^}]*\bon:true \};/.test(out)) throw new Error('rules.ts: the LUNA switch was not found');
  return out;
}
/** the same for a test that bundles with esbuild */
export const lunaPlugin = { name: 'luna-on', setup(b) {
  b.onLoad({ filter: /[\\/](ultra|_shared)[\\/]rules\.ts$/ }, async (a) => ({ contents: lunaOn((await import('node:fs')).readFileSync(a.path, 'utf8')), loader: 'ts' }));
} };
if (!process.env.LUNA_PLUGIN_ONLY) registerHooks({ load(url, context, next) {
  const r = next(url, context);
  return /\/(ultra|_shared)\/rules\.ts$/.test(url) ? { ...r, source: lunaOn(String(r.source)) } : r;
} });
