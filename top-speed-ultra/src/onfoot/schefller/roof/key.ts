// The Rooftop Key at the door (plan section 9): what the lift's R and the stair doors say. Off (ROOFTOP_KEY.on false)
// the roof is not there to be offered; on, it opens for whoever holds the key.
import { ROOFTOP_KEY } from '../../../ultra/rules';

export const roofKey = (owns: (id: string) => boolean): string | null =>
  !ROOFTOP_KEY.on ? 'The rooftop is not open yet' : owns(ROOFTOP_KEY.item) ? null : 'You need the Rooftop Key. It is in Rewards';
