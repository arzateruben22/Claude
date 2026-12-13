// A single, unranked standing mile: Rossini GT, I-405 North. No time of day, user
// strings, identifiers, GPS or world coordinates in the file. Imported runs are
// visual references only. They never enter a profile, record table or scorer.
export const MILE = 1609.344;
export const GHOST_LIMIT = 32768;
const FORMAT = 'OC-405N-GT-1', KEY = 'tsu.' + FORMAT;
export type Ghost = { ms: number; samples: number[] }; // forward and lateral decimetres every 100 ms, plus finish

export function encodeGhost(g: Ghost) { return JSON.stringify([FORMAT, g.ms, g.samples]); }
export function parseGhost(raw: string): Ghost | null {
  if (!raw || raw.length > GHOST_LIMIT) return null;
  try {
    const a = JSON.parse(raw);
    if (!Array.isArray(a) || a.length !== 3 || a[0] !== FORMAT) return null;
    const [, ms, samples] = a;
    if (!Number.isInteger(ms) || ms < 15000 || ms > 120000 || !Array.isArray(samples)
      || samples.length !== 2 * (Math.ceil(ms / 100) + 1) || samples[0] !== 0 || samples[samples.length - 2] !== Math.round(10 * MILE)) return null;
    for (let i = 0; i < samples.length; i += 2) {
      const s = samples[i], d = samples[i + 1];
      if (!Number.isInteger(s) || !Number.isInteger(d) || Math.abs(d) > 240 || s < -1200 || s > 16094) return null;
      if (i && (Math.abs(s - samples[i - 2]) > 115 || Math.abs(d - samples[i - 1]) > 100)) return null;
    }
    return { ms, samples };
  } catch { return null; }
}
export function bestGhost() {
  try { return parseGhost(localStorage.getItem(KEY) ?? ''); } catch { return null; }
}
export function keepGhost(run: Ghost) {
  const data = encodeGhost(run);
  if (!parseGhost(data)) return 'invalid';
  if ((bestGhost()?.ms ?? Infinity) <= run.ms) return 'slower';
  try { localStorage.setItem(KEY, data); return 'saved'; } catch { return 'full'; }
}
export const ghostTime = (ms: number) => (ms / 1000).toFixed(3) + ' s';
