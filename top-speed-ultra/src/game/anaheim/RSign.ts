// The big R sign, version 2, in the drive (owner-refs/briefs/schefller-exterior-2026-12-21.md): the shared plan's
// letter (src/onfoot/schefller/plan.ts) in the stadium's batch, so it shows as far off as the ballpark does. It
// stands in a car park the road graph never enters; its plinths' colliders are the walking page's.
import type { Batch } from './StreetMesh';
import { ORIGIN } from '../../onfoot/lot57/coords';
import { rSign, rSignPlinths } from '../../onfoot/schefller/plan';
import { planSink } from './Schefller';

export function bigR(b: Batch) {
  const s = planSink(b);   // neon codes, which Batch.addStadium keeps: the letter is red after dark, not floodlit peach
  rSign(s, 0); rSign(s, 1);
}

export function signPlaza(b: Batch) {
  // Plaza paving and its night spill. The inner edge of each panel picks up the sign light.
  for (const p of rSignPlinths()) {
    const at = (i: number, size: number) => {
      const a = i * Math.PI / 8;
      return [ORIGIN.x + p.x + Math.cos(a)*size, 0.005, ORIGIN.z + p.z + Math.sin(a)*size];
    };
    for (let i = 0; i < 16; i++) {
      b.quad(0x675a59, ...at(i, 2), ...at(i+1, 2), ...at(i+1, 11), ...at(i, 11));
      b.uplight(212, 0);
      b.triangle(0x675a59, ...at(i+1, 2), ...at(i, 2), ORIGIN.x + p.x, 0.005, ORIGIN.z + p.z);
    }
  }
}
