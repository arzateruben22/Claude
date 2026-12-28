// The police radio's garbled voice, made in code (Pursuit, crazier, 2026-12-22; the brief's section 5): the line's own
// letters become syllables (a vowel's two formants, the hiss of an s, the stop of a t), spoken by a buzz at the speaker's
// pitch through a small, clipped radio speaker. The words can't be made out, and aren't meant to be: the line is on the
// screen. Pure functions here (tests/ground-show.mjs), the nodes that say it are PursuitSound's.

export interface Sound { at: number; len: number; hz: number; f1: number; f2: number; hiss: number; loud: number }   // s from the start; the pitch and the vowel's formants (Hz); 0..1
export interface Speaker { hz: number; rate: number; swing: number; seed: number; level: number }        // pitch; how fast; how much the pitch moves; what makes it as loud as the others (measured: tests/ground-sound.mjs)
export const SPEAKERS: Record<string, Speaker> = {
  Command: { hz: 176, rate: 1.05, swing: 0.3, seed: 10, level: 0.62 },     // (Heat 5's shout, when its recording can't play)
  'Unit 12': { hz: 118, rate: 1, swing: 0.16, seed: 1, level: 0.9 }, 'Unit 7': { hz: 196, rate: 1.08, swing: 0.2, seed: 2, level: 0.58 }, 'Unit 20': { hz: 104, rate: 0.95, swing: 0.12, seed: 3, level: 0.85 },
  'Unit 40': { hz: 92, rate: 0.9, swing: 0.1, seed: 4, level: 0.9 }, 'Unit 31': { hz: 134, rate: 1.1, swing: 0.18, seed: 5, level: 0.8 }, 'Air One': { hz: 126, rate: 0.98, swing: 0.09, seed: 6, level: 0.92 },
  Dispatch: { hz: 208, rate: 1, swing: 0.13, seed: 7, level: 0.6 }, Command: { hz: 176, rate: 1.05, swing: 0.3, seed: 10, level: 0.62 }, 'Falcon flight': { hz: 98, rate: 0.92, swing: 0.06, seed: 8, level: 0.85 },
  'SWAT One': { hz: 88, rate: 1.04, swing: 0.08, seed: 9, level: 0.9 },
};
const VOWEL: Record<string, readonly [number, number]> = { a: [730, 1250], e: [530, 1840], i: [320, 2250], o: [520, 900], u: [340, 1050], y: [310, 2150] };
const HISS: Record<string, number> = { s: 1, z: 0.8, c: 0.8, x: 0.9, f: 0.6, v: 0.35, h: 0.4, t: 0.7, k: 0.6, p: 0.45, j: 0.6, q: 0.6, g: 0.25, d: 0.3, b: 0.2 };

/** a line as sounds, `room` s long at most */
export function speak(text: string, who: Speaker, room: number): Sound[] {
  const out: Sound[] = []; let t = 0, n = who.seed * 7 + 3;
  const r = () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return n / 0x7fffffff; };
  for (const word of text.toLowerCase().match(/[a-z']+|[.,]/g) ?? []) {
    if (word === '.' || word === ',') { t += 0.09; continue; }
    const parts = word.replace(/e(?=$|s$|d$)/, (m, i: number) => (i > 1 && /[aeiouy]/.test(word.slice(0, i)) ? '' : m)).match(/[aeiouy]+|[^aeiouy']+/g) ?? [];
    for (const g of parts) {
      const v = VOWEL[g[0]];
      if (v) {
        const w = VOWEL[g[g.length - 1]], len = 0.085 + 0.03 * Math.min(2, g.length - 1) + 0.02 * r();
        out.push({ at: t, len, hz: who.hz * (1 + who.swing * (r() * 2 - 1)), f1: (v[0] + w[0]) / 2, f2: (v[1] + w[1]) / 2, hiss: 0.05, loud: 0.8 + 0.2 * r() }); t += len;
      } else {
        const h = Math.max(...[...g].map((c) => HISS[c] ?? 0)), len = 0.035 + 0.018 * Math.min(2, g.length - 1);
        out.push({ at: t, len, hz: who.hz * 0.94, f1: 260, f2: 1300, hiss: h, loud: h > 0.5 ? 0.05 : 0.38 }); t += len;
      }
    }
    t += 0.028;
  }
  // it falls towards its end, and fits the time there is
  const k = Math.min(1 / who.rate, t > 0 ? room / t : 1);
  for (const s of out) { s.at *= k; s.len *= k; s.hz *= 1.06 - 0.16 * (s.at / Math.max(0.01, t * k)); }
  return out;
}
export const lengthOf = (s: readonly Sound[]) => (s.length ? s[s.length - 1].at + s[s.length - 1].len : 0);
