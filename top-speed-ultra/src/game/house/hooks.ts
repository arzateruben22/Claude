// attachHouse: the house earns from what Progress already emits (PROJECT_OC_HOUSE.md section 16.1), and the one-time
// migration that needs the profile (section 13.3). Nothing Progress pays changes: the house only listens.
//
//   after every Progress tick      syncMiles(progress.s.miles), roadPoints(progress.s.points)
//   after every venue tick         roadPoints(progress.s.points)
//   'goal'                         goal(kind)                (the venue goal: a Boulevard Crate)
//   'allthree'                     allThree()                (5 gems)
//   'weekly'                       weekly()                  (30 gems, a Weekly Crate, a lived-in week)
//   'stamp' (first visit), 'ladder' rung(venue, rung)        (rung gems and a Boulevard Crate, once each)
//   'chase' (new, every Pursuit step) chase(heat)            (one Heat Crate a day at Heat 4)
//
// The ticks are wrapped on this Progress instance (restored by the returned function), so the game needs one call,
// attachHouse(...), and no change where it calls progress.tick. Progress and the profile are imported as types only.
import type { Progress } from '../progress';
import type { Profile, ProfileBook } from '../profile';
import type { HouseBook } from './HouseBook';
import { D } from './config';
import type { VenueId } from './types';

const ORANGEWOOD = D.migration.orangewood, REFUND = D.migration.refund, PLAQUE = D.migration.plaque;
type HouseProfile = Profile & { orangewoodRefund?: boolean; orangewoodGranted?: boolean };

/** Orangewood becomes the house, crash-safe. A buyer (it is in profile.homes and the house never gave it) gets the 8,000
 *  back once and the First Tenant plaque: (1) the house save says 'pending', (2) the profile is written with the credits
 *  AND orangewoodRefund: true in the same write, (3) the house save says 'done' with the plaque. On a later load,
 *  'pending' with the flag finishes (3); 'pending' without it repeats (2). The flag also stops a lost or cleared house
 *  save from paying again. Everyone else gets Orangewood added to profile.homes (orangewoodGranted: true), so garage
 *  slots stay what a buyer's were. Runs only once the key is given. */
export function orangewood(profile: ProfileBook, house: HouseBook): 'waiting' | 'done' | 'granted' | 'refunded' {
  if (house.readonly || !house.hasKey) return 'waiting';
  const p = profile.p as HouseProfile, m = house.s.migrated;
  if (m.homes === 'done') return 'done';
  if (m.homes === 'no') {
    const bought = p.homes.includes(ORANGEWOOD) && !p.orangewoodGranted && !p.orangewoodRefund;
    if (!bought) {
      if (!p.homes.includes(ORANGEWOOD)) { p.homes.push(ORANGEWOOD); if (!p.home) p.home = ORANGEWOOD; }
      if (!p.orangewoodRefund) p.orangewoodGranted = true;
      profile.save();
      if (p.orangewoodRefund) house.addPlaque(PLAQUE);           // refunded under an earlier house save
      m.homes = 'done'; house.save();
      return 'granted';
    }
    m.homes = 'pending'; house.save();                                   // write 1
  }
  if (!p.orangewoodRefund) { p.credits += REFUND; p.orangewoodRefund = true; profile.save(); }   // write 2
  m.homes = 'done'; house.addPlaque(PLAQUE); house.save();        // write 3
  return 'refunded';
}

export function attachHouse(progress: Progress, profile: ProfileBook, house: HouseBook): () => void {
  // the first attach: the baseline (past miles earn no crates; the key at 5 active miles; the welcome Legend Crate)
  if (!house.started) {
    const s = progress.s;
    house.baseline({ miles: s.miles, points: s.points, rungs: { lot57: progress.rungOf('lot57'), stoppage: progress.rungOf('stoppage') }, heat4: s.hyper.chase > 0 });
  }
  const offHouse = house.on((e) => { if (e.type === 'key') orangewood(profile, house); });
  orangewood(profile, house);                                            // the key given before, or a 'pending' left by a crash
  const venue = (v: string): VenueId | null => (v === 'lot57' || v === 'stoppage' ? v : null);
  const offProgress = progress.on((e) => {
    switch (e.type) {
      case 'chase': house.chase(e.heat); return;                         // every Pursuit step: nothing else to do
      case 'goal': house.goal(e.goal.kind); break;
      case 'allthree': house.allThree(); break;
      case 'weekly': house.weekly(); break;
      case 'stamp': { const v = venue(e.venue); if (v && e.stamp === 'visit') house.rung(v, 1); break; }
      case 'ladder': { const v = venue(e.venue); if (v && e.rung >= 1 && e.rung <= 3) house.rung(v, e.rung as 1 | 2 | 3); break; }
      default: break;
    }
    house.roadPoints(progress.s.points);
  });
  const tick = progress.tick, venueTick = progress.venueTick;
  const tickW: Progress['tick'] = function (dt, o) {
    tick.call(progress, dt, o);
    try { house.syncMiles(progress.s.miles); house.roadPoints(progress.s.points); } catch { /* the house must not stop the game */ }
  };
  const venueTickW: Progress['venueTick'] = function (v, dt, o) {
    venueTick.call(progress, v, dt, o);
    try { house.roadPoints(progress.s.points); } catch { /* the house must not stop the game */ }
  };
  progress.tick = tickW; progress.venueTick = venueTickW;
  house.syncMiles(progress.s.miles); house.roadPoints(progress.s.points);
  return () => {
    offProgress(); offHouse();
    if (progress.tick === tickW) progress.tick = tick;
    if (progress.venueTick === venueTickW) progress.venueTick = venueTick;
  };
}

