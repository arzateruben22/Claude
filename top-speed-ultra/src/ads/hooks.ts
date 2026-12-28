// The iPhone app build's ties between the game (src/game/Game.ts) and the ad chunk (src/ads/AdLayer.tsx, loaded lazily
// by src/ui/App.tsx). Game.ts reads and writes this object only inside `if (IOS_APP)` blocks, so a web build drops the
// whole file and every line that touches it (src/platform.ts; checked by tests/app-build.mjs group `ads` and
// tests/web-build-diff.py). Ads are the app's only (CLAUDE.md "Ads", PROJECT_OC_ADS.md).
//
// Nothing here gives anything: an ad never changes credits, XP, score, the car or the run's bests. The one thing an
// ad does is Pursuit's opt-in continue after a bust, once per run, and a continued run is taken off the leaderboard and
// the bests and earns nothing from the moment of the continue (Game.ts endRun and the earning gates).
import type * as THREE from 'three';
import type { Network } from '../game/world/Network';

/** what the ad chunk may see and do in the game: set by Game.init in the app build */
export interface AdGame {
  readonly camera: THREE.PerspectiveCamera;
  readonly net: Network;
  /** put an object in the scene (in the Retro style's materials while that style is on) or take it out */
  adopt(o: THREE.Object3D, on: boolean): void;
  /** the run under the player's control right now: 'free', 'pursuit', or null (the menu's drive, an ended run, on foot) */
  run(): 'free' | 'pursuit' | null;
  /** the drive is paused (the pause screen, a hidden app) */
  paused(): boolean;
  /** 0 at night .. 1 by day */
  daylight(): number;
  /** the graphics preset: 'low' | 'medium' | 'high' | 'ultra' */
  quality(): string;
  /** the player's car, in world metres */
  player(): { x: number; z: number };
  /** Pursuit, after a full rewarded view: the chase goes on from just before the bust (heat, clock and score as they were) */
  continueChase(): void;
  /** Pursuit, after "No thanks", a skipped view or no ad: the run ends as it stood, Busted (or Stopped by SWAT) */
  endBusted(): void;
  /** the run whose results screen is up right now (its start's number), or 0: a drive, the menu, a pause, on foot */
  resultsUp(): number;
  /** the game's sound off while a full-screen ad is up, and back after it */
  quiet(on: boolean): void;
}

export interface AdRun {
  /** the continue card was offered this run (once per run) */
  offered: boolean;
  /** the run was continued with an ad: off the leaderboard and the bests, no earnings from the continue on */
  continued: boolean;
  /** the game is held at the bust while the card (or the ad) is up: nothing moves */
  hold: boolean;
  /** a rewarded ad played in this run (watched through or not): no full-screen ad on its results */
  watched: boolean;
  /** Pursuit's clock (s) until which the Busted meter can't fill again after a continue */
  graceUntil: number;
  /** where the car was the last time it was clear of the Busted meter: the continue puts it back there */
  snap: { path: unknown; s: number; d: number; v: number; ok: boolean };
}

export const adHooks = {
  game: null as AdGame | null,
  /** the ad chunk's frame step (the billboards and their impression count), after the camera moves */
  frame: null as ((dt: number) => void) | null,
  /** at a Pursuit bust, or at the SWAT wall (`why`: the card's heading): true when the chunk shows the continue card (the game then holds); false ends the run now */
  bust: null as ((why?: string) => boolean) | null,
  /** a run's results screen has just come up (results-ad.ts counts it; every 5th may show a full-screen ad) */
  results: null as ((r: { mode: string; deviceRun: boolean; rewarded: boolean }) => void) | null,
  /** open the store over the results (App.tsx): the ad's quiet "Remove ads" link */
  store: null as (() => void) | null,
  run: { offered: false, continued: false, hold: false, watched: false, graceUntil: 0, snap: { path: null, s: 0, d: 0, v: 0, ok: false } } as AdRun,
};

/** a new run: no card offered, not continued */
export function adRunReset(r: AdRun) {
  r.offered = false; r.continued = false; r.hold = false; r.watched = false; r.graceUntil = 0; r.snap.ok = false; r.snap.path = null;
}
