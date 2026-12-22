// The big R sign, version 2, in the drive (owner-refs/briefs/schefller-exterior-2026-12-21.md): the shared plan's
// letter (src/onfoot/schefller/plan.ts) in the stadium's batch, so it shows as far off as the ballpark does. It
// stands in a car park the road graph never enters; its plinths' colliders are the walking page's.
import type { Batch } from './StreetMesh';
import { rSign } from '../../onfoot/schefller/plan';
import { planSink } from './Schefller';

export function bigR(b: Batch) {
  const s = planSink(b);   // neon codes, which Batch.addStadium keeps: the letter is red after dark, not floodlit peach
  rSign(s, 0); rSign(s, 1);
}
