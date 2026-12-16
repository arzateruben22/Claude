// The house's seeded generator and string hash. `rng` is the simulator's generator (tests/house-sim.mjs `rng`, a
// mulberry32), so a reviewer can replay any stream in either; tests/house.mjs rng.same checks the two agree.
// A crate's contents are rolled from rng(hash32(save seed, crate uid)): the same save and serial give the same crate.

/** mulberry32: a 32-bit seed to a function giving uniform numbers in [0, 1) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a over the parts (as text, with a separator), to an unsigned 32-bit number (the same FNV-1a progress.ts uses for
 *  its daily goals) */
export function hash32(...parts: (string | number)[]): number {
  const s = parts.join('\u0001');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** the generator for one crate's contents */
export const crateRng = (seed: number, uid: number) => rng(hash32('crate', seed, uid));

/** a new save's seed: random where the platform has a generator, never 0 */
export function randomSeed(): number {
  try {
    const a = new Uint32Array(1);
    globalThis.crypto.getRandomValues(a);
    return a[0] || 1;
  } catch {
    return (Math.floor(Math.random() * 4294967295) >>> 0) || 1;
  }
}
