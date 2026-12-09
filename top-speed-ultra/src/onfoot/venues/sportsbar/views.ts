// The bar's three views: Lot 57's two person views and the overhead build view (engine/overhead.ts).
import type { View } from '../../engine/player';
export type BarView = View | 'overhead';
export const VIEWS: BarView[] = ['first', 'third', 'overhead'];
/** V (and the gamepad's view button): first and third person swap (owner, 2026-12-08: the 1st | 3rd switch); the top
 *  view is O, or Camera & graphics in the settings */
export const nextView = (v: BarView): BarView => (v === 'first' ? 'third' : 'first');
