// Each Epic item's chance on a case from now, as the screens write it: Epic's 9% over the pool, exactly as the ledger's switches
// (src/ultra/rules.ts LUNA, HALO) make it: 1.8% with five, 1.5% since the OC Halo makes six. A test that wrote 1.8% itself names it from here.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/ultra/rules.ts', import.meta.url), 'utf8');
const on = (name) => { const m = src.match(new RegExp(`export const ${name} = \\{[^}]*\\bon: ?(true|false)`)); if (!m) throw new Error(`rules.ts: no ${name} switch`); return +(m[1] === 'true'); };
export const EPICS = 4 + on('LUNA') + on('HALO');
export const EACH = 9 / EPICS + '%';
/** a pattern written with 1\.8%, for the chance as it is now */
export const nowRe = (r) => new RegExp(r.source.replaceAll('1\\.8%', EACH.replace('.', '\\.')), r.flags);
/** the OC Halo's build flag (vite.config.ts), for a test that bundles screens itself */
export const HALO_FLAG = { __HALO__: String(!!on('HALO')) };
