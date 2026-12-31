// A local set against one computer driver. A title never changes the player's car.
import type { Tune } from './anaheim/TagBot';

const KEY = 'oc.tag.ladder.v1';
const names = ['Dale', 'Rosa', 'Tank', 'Nico', 'Vee', 'Midnight'];
const ranks = ['Rookie', 'Lookout', 'Runner', 'Wheelman', 'Getaway Driver', 'Hotshot', 'Ace', 'Ringleader', 'Kingpin', 'Legend'];
const thresholds = [0, 6, 14, 26, 40, 60, 84, 110, 138, 166];
type Ladder = { level: number; wins: number; losses: number; points: number; rounds: number };

export function ladder(): Ladder {
  try {
    const a: Ladder = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (a && [a.level, a.wins, a.losses, a.points, a.rounds].every(x => Number.isSafeInteger(x) && x >= 0)
        && a.level < names.length && a.wins <= 2 && a.losses <= 2) return a;
  } catch { /* storage is optional */ }
  return { level: 0, wins: 0, losses: 0, points: 0, rounds: 0 };
}

export function driver(set: Ladder) { return names[set.level]; }

export function pace(set: Ladder, base: Tune): Tune {
  switch (set.level) {
    case 1: return { ...base, scatter: base.scatter * .94 };
    case 2: return { ...base, base: base.base + 1, copEvery: base.copEvery * .94 };
    case 3: return { ...base, robberEvery: base.robberEvery * .76 };
    case 4: return { ...base, base: base.base + 2, copEvery: base.copEvery * .92 };
    case 5: return { ...base, base: base.base + 2, scatter: base.scatter * .85, robberEvery: base.robberEvery * .8 };
    default: return base;
  }
}

// Play all three introductions with Dale. Later sets finish at two wins.
export function finishSet(set: Ladder, win: boolean, eligible: boolean) {
  const wins = set.wins + Number(eligible && win), losses = set.losses + Number(eligible && !win);
  const rounds = set.rounds + Number(eligible);
  const done = eligible && rounds >= 3 && Math.max(wins, losses) >= 2;
  const cleared = done && wins > losses;
  const points = set.points + (eligible ? win ? 3 : 1 : 0) + (cleared ? 2 : 0);
  const level = cleared ? (set.level + 1) % names.length : set.level;
  const next = { level, wins: done ? 0 : wins, losses: done ? 0 : losses, rounds, points };
  if (eligible) {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* play without storage */ }
  }
  const i = thresholds.filter(n => n <= points).length - 1;
  const end = thresholds[i + 1], floor = thresholds[i];
  const remaining = (end ?? points) - points;
  // A title is cosmetic. Measure progress within this rank, so a 3-point
  // win fills half the Rookie meter and never changes a saved score.
  const progress = end === undefined ? 1 : (points - floor) / (end - floor);
  return { wins, losses, next: driver(next), challenger: names[(set.level + 1) % names.length], cleared, done,
    rank: ranks[i], remaining, progress, promoted: set.points < floor, earned: points - set.points };
}
