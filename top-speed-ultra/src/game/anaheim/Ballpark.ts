// The ballpark as a backdrop in the drive (owner-refs/briefs/schefller-exterior-2026-12-21.md): the shared plan's
// two-tier stone arcade, green roof, gate, caps, palms and light towers (src/onfoot/schefller/plan.ts), all
// thirty-two bays, in the stadium's one resident batch (District.bowlTile). Outside only: it can't be entered.
// Our own marks: the R on the caps. No team, league or broadcaster.
import type { Batch } from './StreetMesh';
import { ballpark as plan } from '../../onfoot/schefller/plan';
import { planSink } from './Schefller';

export function ballpark(b: Batch) {
  const s = planSink(b, true);
  plan(s, 0);
  plan(s, 1);
}
