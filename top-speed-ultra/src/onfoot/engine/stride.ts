// How one of the crowd walks a path (owner, 2026-12-21: "make sure npcs aren't gladding when walking and actually have a
// walking animation with their feet"; owner-refs/briefs/people-variety-2026-12-21.md, part 2). The walk used to be at
// full speed from its first frame and to snap round every corner, so for the first steps the body slid off backwards or
// sideways while it was still turning and both feet slid along with it (foot slide 0.30 to 0.45 of a short walk). Now:
//   - they turn to the way they're going first (stepping on the spot: the animator's standing steps), and set off as they
//     come round to it, up to their pace in about half a second;
//   - a corner is rounded: they head for a point a little ahead along the path, not for the corner itself;
//   - the last step lands exactly on the path's end.
// Pure (no three.js, nothing allocated a step): the bar's crowd steps every walking guest with it once a frame
// (venues/sportsbar/crowd.ts). A fast-forward step (a sim second at once, nobody watching) doesn't use it.
// Measured on the block rigs over about 580 random walks of 1 to 2.7 m, from standing and off every kind of seat: the
// old step's worst foot slide 0.45 (16 over 0.3), this one's 0.28 (none), its 99th percentile 0.23.

export interface Walker {
  x: number; z: number; heading: number;
  /** the ground speed now (m/s): 0 when a walk starts */
  pace: number;
  /** the waypoint they're heading for */
  pi: number;
}
type P2 = readonly [number, number];

export const STRIDE = {
  /** the point they head for is this far ahead along the path (m); a waypoint is passed within `near` of it (more than
   *  half of `look`, so a hairpin's point ahead never falls on where they stand) */
  look: 0.45, near: 0.24,
  /** the turn: at most this fast (rad/s), eased over `tau` (s) */
  turn: 5.5, tau: 0.08,
  /** full pace facing within a0 of the way, standing still turned a1 or more off it (radians) */
  a0: (20 * Math.PI) / 180, a1: (70 * Math.PI) / 180,
  /** speeding up and slowing down (m/s2) */
  up: 2.2, down: 6,
};

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** one step of dt seconds along `path` at `speed`; true when they've reached its end (and stand on it exactly) */
export function strideStep(n: Walker, path: readonly P2[], speed: number, dt: number): boolean {
  const S = STRIDE, last = path.length - 1;
  // the point ahead: `look` metres along what's left of the path (its end when there's less)
  let left = S.look, px = n.x, pz = n.z, ax = n.x, az = n.z;
  for (let i = n.pi; i <= last; i++) {
    const dx = path[i][0] - px, dz = path[i][1] - pz, d = Math.hypot(dx, dz);
    if (d >= left) { ax = px + (dx / d) * left; az = pz + (dz / d) * left; break; }
    left -= d; px = ax = path[i][0]; pz = az = path[i][1];
  }
  const dx = ax - n.x, dz = az - n.z, D = Math.hypot(dx, dz);
  if (D > 1e-4) {
    const way = Math.atan2(dx, dz), most = S.turn * dt;
    let turn = wrap(way - n.heading) * (1 - Math.exp(-dt / S.tau));
    turn = turn < -most ? -most : turn > most ? most : turn;
    n.heading += turn;
    // the pace: none while they still face away from it, theirs once they face it
    let k = (Math.abs(wrap(way - n.heading)) - S.a0) / (S.a1 - S.a0);
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    const want = speed * (1 - k * k * (3 - 2 * k));
    n.pace = want < n.pace ? Math.max(want, n.pace - S.down * dt) : Math.min(want, n.pace + S.up * dt);
    const go = Math.min(D, n.pace * dt);
    n.x += (dx / D) * go; n.z += (dz / D) * go;
  }
  while (n.pi < last && Math.hypot(path[n.pi][0] - n.x, path[n.pi][1] - n.z) < S.near) n.pi++;
  if (n.pi >= last) {
    const e = path[last];
    if (Math.hypot(e[0] - n.x, e[1] - n.z) < 0.004 + 0.5 * n.pace * dt) { n.x = e[0]; n.z = e[1]; return true; }
  }
  return false;
}

/** a path without the walk grid's little doglegs: its ends snap to the nearest free cell's middle, up to a cell away and
 *  often behind them, so a walk began (and ended) with a step or two the wrong way. A waypoint within `r` of either end
 *  is dropped when the straight line past it is clear (`clear` tests the part beyond `r` of that end) */
export function tidyPath(path: [number, number][], from: P2, clear: (ax: number, az: number, bx: number, bz: number) => boolean, r = 0.42): [number, number][] {
  const beyond = (a: P2, b: P2) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= r) return true;
    const k = r / d; return clear(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, b[0], b[1]);
  };
  while (path.length > 1 && Math.hypot(path[0][0] - from[0], path[0][1] - from[1]) < r && beyond(from, path[1])) path.shift();
  for (let n = path.length; n > 1; n = path.length) {
    const e = path[n - 1], m = path[n - 2], b = n > 2 ? path[n - 3] : from;
    if (Math.hypot(m[0] - e[0], m[1] - e[1]) >= r || !beyond(e, b)) break;
    path.splice(n - 2, 1);
  }
  return path;
}
