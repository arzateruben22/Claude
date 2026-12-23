// Gameplay reports facts only. The ledger decides eligibility, duplicate claims and payouts.
import { calendar, type Activity, type Find, type Goal } from './rules';
import { CAR_MILES, type ProgressState } from '../game/progress';

let sequence = 0;
function emit(event: Activity, key: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('ocu:activity', { detail: { event, key: event + '.' + key } }));
}

// One id per actual occurrence. Keep it through any retries. A later, separate
// completion can advance an earlier pass week, never another current goal.
export function played(event: Exclude<Goal, 'miles'>) {
  const now = Date.now();
  const id = globalThis.crypto?.randomUUID?.() ?? now.toString(36) + '-' + (++sequence);
  emit(event, calendar(now).week + '.' + id);
}

// Gems found in one run or ride, written once when it ends (rules.ts FOUND keeps the day's limits; src/game/pursuit/finds.ts
// keeps the claim until it is answered). `done` hears how many the wallet took, or null when it could not be asked now.
// `wallet`: the one it was found with (bridge.ts findsLeft), the only one it is ever written into.
export interface FindClaim { id: string; from: Find; gems: number; wallet: string }
export function found(claim: FindClaim, done: (paid: number | null) => void) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('ocu:found', { detail: { claim, done } }));
}

export function dailyComplete() { emit('daily', calendar(Date.now()).day); }

export function photoResult(outcome: string) {
  if (outcome === 'shared' || outcome === 'saved') played('photo');
}

export class DriveEvents {
  private week = '';
  private nextWeek = 0;
  private checkedAt = 0;
  private maxWeeks = 0;
  private viaExit = false;
  private clean = true;

  start() { this.viaExit = false; this.clean = true; }
  automated() { this.clean = false; }
  enterCity(manualRamp: boolean) { this.viaExit = manualRamp; }

  park(manualInCity: boolean) {
    if (manualInCity && this.viaExit) played('exit');
    this.viaExit = false; // re-parking on this block isn't another freeway exit
  }

  finish(activeMiles: number, collisions: number) {
    if (this.clean && !collisions && activeMiles >= 1) played('clean');
    this.clean = false;
  }

  // Observe the existing active, tune-capped odometer. No extra distance
  // integration, writing on each frame, or Intl/date allocations on the hot path.
  drive(s: ProgressState, before: number, wrongWay: boolean, now = Date.now()) {
    if (wrongWay) this.clean = false;
    if (s.miles <= before) return;
    if (now >= this.nextWeek || now < this.checkedAt) {
      const c = calendar(now);
      this.week = c.week; this.nextWeek = c.nextWeek; this.maxWeeks = c.index;
    }
    this.checkedAt = now;
    if (s.ultraDrive?.week !== this.week) s.ultraDrive = { week: this.week, start: before };
    const start = s.ultraDrive.start, miles = Math.floor(s.miles - start);
    if (miles > Math.floor(before - start)) {
      if (miles <= this.maxWeeks) emit('miles', this.week + '.' + miles);
      if (miles === 3) emit('solo', this.week);
    }

    // First active mile teaches manual driving. The Brio and Commuter
    // thresholds use active miles so Auto-drive can't unlock premium rewards.
    if (before < 1 && s.miles >= 1) emit('tutorial', 'first-mile');
    const career = CAR_MILES['rossini-brio'];
    if (before < career && s.miles >= career) emit('career', 'brio');
    if (before < 100 && s.miles >= 100) emit('achievement', 'commuter');
  }
}
