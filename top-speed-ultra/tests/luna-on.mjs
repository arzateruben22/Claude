// Runs any Node test with Luna's switch where the test wants it, without touching the source: the game's and the server's
// rules.ts load with `on` as asked. The switch itself is in src/ultra/rules.ts (LUNA; true since 2026-12-22).
//   [LUNA_SWITCH=off] node --import ./tests/luna-on.mjs --experimental-strip-types --no-warnings --test tests/luna-cases.mjs
import { registerHooks } from 'node:module';
export function lunaSwitch(source, on) {
  const out = source.replace(/(export const LUNA = \{[^}]*\bon:)(false|true)( \};)/, `$1${on}$3`);
  if (!new RegExp(`export const LUNA = \\{[^}]*\\bon:${on} \\};`).test(out)) throw new Error('rules.ts: the LUNA switch was not found');
  return out;
}
/** the same for a test that bundles with esbuild */
export const lunaPlugin = (on) => ({ name: 'luna-switch', setup(b) {
  b.onLoad({ filter: /[\\/](ultra|_shared)[\\/]rules\.ts$/ }, async (a) => ({ contents: lunaSwitch((await import('node:fs')).readFileSync(a.path, 'utf8'), on), loader: 'ts' }));
} });
if (!process.env.LUNA_PLUGIN_ONLY) registerHooks({ load(url, context, next) {
  const r = next(url, context);
  return /\/(ultra|_shared)\/rules\.ts$/.test(url) ? { ...r, source: lunaSwitch(String(r.source), process.env.LUNA_SWITCH !== 'off') } : r;
} });
