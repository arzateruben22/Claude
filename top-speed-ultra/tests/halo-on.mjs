// Runs any Node test with the OC Halo's switch where the test wants it, without touching the source: the game's and the server's
// rules.ts load with `on` as asked. The switch itself is in src/ultra/rules.ts (HALO).
//   [HALO_SWITCH=off] node --import ./tests/halo-on.mjs --experimental-strip-types --no-warnings --test tests/halo-cases.mjs
import { registerHooks } from 'node:module';
export function haloSwitch(source, on) {
  const out = source.replace(/(export const HALO = \{[^}]*\bon:)(false|true)( \};)/, `$1${on}$3`);
  if (!new RegExp(`export const HALO = \\{[^}]*\\bon:${on} \\};`).test(out)) throw new Error('rules.ts: the HALO switch was not found');
  return out;
}
/** the same for a test that bundles with esbuild */
export const haloPlugin = (on) => ({ name: 'halo-switch', setup(b) {
  b.onLoad({ filter: /[\\/](ultra|_shared)[\\/]rules\.ts$/ }, async (a) => ({ contents: haloSwitch((await import('node:fs')).readFileSync(a.path, 'utf8'), on), loader: 'ts' }));
} });
if (!process.env.HALO_PLUGIN_ONLY) registerHooks({ load(url, context, next) {
  const r = next(url, context);
  return /\/(ultra|_shared)\/rules\.ts$/.test(url) ? { ...r, source: haloSwitch(String(r.source), process.env.HALO_SWITCH !== 'off') } : r;
} });
