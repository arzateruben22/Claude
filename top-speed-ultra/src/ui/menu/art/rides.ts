// Made by tools/menu-street.py: each car from behind for the menu's street (white paint, and a mask of where the paint is).
import oc_hyper from './oc-hyper.webp';
import oc_hyper_p from './oc-hyper-paint.webp';
import oc_halo from './oc_halo.webp';
import oc_monarch from './oc_monarch.webp';
import oc_vespera from './oc_vespera.webp';
import rossini_brio from './rossini-brio.webp';
import rossini_brio_p from './rossini-brio-paint.webp';
import rossini_corsa from './rossini-corsa.webp';
import rossini_corsa_p from './rossini-corsa-paint.webp';
import rossini_gt from './rossini-gt.webp';
import rossini_gt_p from './rossini-gt-paint.webp';
import rossini_scarlatta from './rossini-scarlatta.webp';
import rossini_scarlatta_p from './rossini-scarlatta-paint.webp';
import vela_e from './vela-e.webp';
import vela_e_p from './vela-e-paint.webp';
export type Ride = { pic: string; paint?: string; w: number; h: number };
export const RIDES: Record<string, Ride> = {
  'oc-hyper': { pic: oc_hyper, paint: oc_hyper_p, w: 599, h: 438 },
  ...(typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ ? { 'oc_halo': { pic: oc_halo, w: 549, h: 396 } } : {}),
  ...(typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ ? { 'oc_monarch': { pic: oc_monarch, w: 578, h: 549 } } : {}),
  'oc_vespera': { pic: oc_vespera, w: 580, h: 441 },
  'rossini-brio': { pic: rossini_brio, paint: rossini_brio_p, w: 515, h: 413 },
  'rossini-corsa': { pic: rossini_corsa, paint: rossini_corsa_p, w: 578, h: 462 },
  'rossini-gt': { pic: rossini_gt, paint: rossini_gt_p, w: 560, h: 436 },
  'rossini-scarlatta': { pic: rossini_scarlatta, paint: rossini_scarlatta_p, w: 599, h: 424 },
  'vela-e': { pic: vela_e, paint: vela_e_p, w: 564, h: 449 },
};
/** a car whose picture is another's (the same body) */
export const RIDE_AS: Record<string, string> = {};
