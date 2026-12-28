// Two finds in Pursuit: the Autopilot and the loop track, and the gems both pay (owner, 2026-12-21: "Make a power up to
// have auto drive as well too for like 10 seconds and let's you collect some gems too ... And make an ultra rare drop where
// it loads the ... track that we designed a while ago and you just collect gems too"; owner-refs/briefs/pursuit-drops-2026-12-21.md).
//
// EVERY number of that brief is in this one table, as the crazier Pursuit's are in table.ts (CHASE): change a number here and
// nowhere else. Seconds, metres and m/s unless the name says otherwise. The day's limits on gems are not here: they are the
// wallet's own rule (src/ultra/rules.ts FOUND), so the server keeps the same ones.

export const DROPS = {
  // ---- 1. the Autopilot
  autopilot: {
    heat: 2,                         // from this heat
    secs: 10,                        // it drives this long,
    end: 1,                          // hands over softly in the last of them,
    straight: 0.45,                  // s before the very last moment from which it only straightens, on no new line
    more: 1.5,                       // and keeps the wheel at most this much longer while the lane ahead is not clear
    wall: 6, wallIn: 6,              // or at most this much more on top of it, when a SWAT wall stands in the car's lane less than so many s ahead
    moveOn: 2.6,                     // s it gives itself to change lanes once more when the one it is in is shut ahead as the time runs out
    moveBy: 0.1, footDown: 1.9,      // it starts that move at the latest this long before its time; and s the lane must be free for with the pedal down
    coast: 1.8,                      // the car is yours; until you steer, for at most this long, it goes on holding its lane
    // a lean that was already there as it let go is no steering yet (the thumb rests there): it counts from its next move, `heldMove` more of
    // it or the other way; one that is simply held on counts after `heldFor` s, coming in over `heldIn`; let go, the lane is held as for no hand
    // (shorter since 2026-12-23, the owner: "auto drive or whatever still seems to make it get stuck"; it was 0.5, 0.6 and 0.3)
    heldFor: 0.2, heldIn: 0.35, heldMove: 0.1,
    // while it drives, a light or short lean picks a lane; the wheel pushed this far for this long takes the car back, coming in over `heldIn`.
    // (One that was there as it took over counts once it has let up, or once its ten seconds are up)
    takeAt: 0.8, takeFor: 0.45,
    free: 4,                         // s with no minimum speed after it, and no unit's meter: the car is yours again
    give: 0.5, giveMore: 1.2,        // touching the brake: the car is yours this soon (straightened first); at most this much later when it is just going round somebody
    pastIn: 1.3,                     // s: somebody in the way this close is somebody it is going round
    steady: 2.5,                     // s before it reaches a car from which that one makes no more room for the jets
    ease: 7,                         // m/s slower than you the police drive meanwhile
    grip: 1.5,                       // the tyres' grip while it drives (Locked In's is 1.35): it is better than you
    handling: 0.2,                   // and the car's handling profile, whatever the player's: his comes back with the wheel
    // its hands (autopilot.ts hold): s it steers ahead of the nose, how firmly it holds its line (1/s), and the most it asks for (m/s2)
    lead: 0.014, firm: 7, most: 13.4,
    // the plan (planner.ts): what a way through the traffic costs
    plan: {
      every: 0.15,                   // s between plans
      // the speeds it tries, in order: metres a second squared off for so many seconds, then flat out; `follow`: hang back this
      // much slower than the car in front; and the price of not going flat out
      speeds: [
        { lift: 0, secs: 0, follow: 0, fee: 0 },
        { lift: 1.5, secs: 0.7, follow: 0, fee: 2.5 },
        { lift: 5, secs: 0.7, follow: 0, fee: 6 },
        { lift: 9, secs: 1.1, follow: 0, fee: 12 },
        { lift: 9, secs: 2, follow: 0, fee: 20 },
        { lift: 11, secs: 0, follow: 1.5, fee: 34 },
        { lift: 12, secs: 3, follow: 0, fee: 45 },
        { lift: 12.5, secs: 9, follow: 0, fee: 70 },
      ],
      edge: 1.05,                    // m: how near a lane's outer edge the middle of the car may go
      bend: 7.5, slow: 5, hard: 10,  // m/s2: sideways in a bend, slowing for one, and the most it brakes for one
      sweep: 14,                     // m either side: how much of the road counts as the bend at a place
      first: 8,                      // m/s2: what the line may ask from the car as it is now, before the road's own bounds count
      grip: 11, limit: 13.2, later: 10.8,   // m/s2: the most the search asks of the tyres sideways, the bend included, the most a finished line may, and more than 0.8 s ahead
      nose: 2.2, doubt: 0.35, sure: 0.1,   // m kept ahead and behind, growing with the square of the seconds ahead (less when it is that or nothing)
      side: 0.52,                    // m kept at the side by the search (body to body)
      pass: 0.62,                    // and by the finished line: under 0.9 m is a near miss
      least: 0.34,                   // a line that comes nearer than this is thrown away
      hair: 0.12,                    // unless the car is on it already and nothing better is left: then this will do
      close: 0.45, thrill: 3, brush: 7,   // passing within this of the side, this many m/s quicker, is worth this
      shy: 0.7, shyFee: 0.6,         // sitting beside somebody costs a little
      middle: 0.1, settle: 1.6,      // off a lane's middle; and in the quiet stretch before the hand-over
      quiet: 0.9, still: 9,          // s before the hand-over the line is straight, and how much a move costs from then on
      handSoon: 1.2, handSlow: 4, handBend: 4.2,   // from this many s before the hand-over it slows this hard (m/s2) in a bend that asks more than this of the tyres
      settleLean: 2.4, joinIn: 160,  // s before the hand-over from which a lean is no longer followed; m within which somebody can be followed out of trouble
      across: 2, tail: 9,            // m/s sideways it counts on to be past spikes in time; and how much quicker somebody right behind may be and still be only following
      soonSpikes: 6, unsure: 5,      // s before it is there from which a strip still to be laid is planned round, and m of road it may lie either way
      after: 2.9,                    // s after the hand-over the lane must stay free: what comes later is the player's
      farLeft: 0.35,                 // the far left lane is the free ride, and where the spikes are
      push: 0.55, slide: 0.05, stray: 0.6,   // changing the sideways speed; moving sideways; still moving at the end
      lean: 1.1,                     // a lane towards where the player leans, a step
      gem: 5, gemReach: 0.9,         // passing through a gem, within this many m
      clear: 4.5, shut: 20,          // s of free lane wanted beyond the plan's end, and the price of none
      wall: 4.5, wallFee: 2.5,       // and so many s more of it before a SWAT wall, whose lane costs that much more: behind a slow car is better
      lookBrake: 1.6, lookSide: 0.8, // s a car is taken to go on braking, or drifting sideways
      even: 1, jerk: 9, start: 4e4,  // the string: least push, least change of push, and how firmly it starts from the car
      pull: 0.02, graze: 0.05, grip2: 2, home: 0.12, homeIn: 1.2,   // how firmly it holds to the way found; how far off the nearest it passes somebody close, and how firmly; and to its lane in the last stretch, when within this many m of its middle
      rho: 2, rounds: 60,            // how it is pulled tight between the bounds, and the most times
    },
  },
  // its ring on the road (ring.ts)
  ring: {
    heat: 2, first: [10, 20],        // from this heat, the first this many s into it
    every: [60, 75], again: [8, 14], // s from the end of a ride (or a ring passed by) to the next; from one a car drove through
    own: 3,                          // s the player must have steered for himself since the last ride
    lead: 5.5, near: 200, far: 520,  // it shows itself about this many s ahead, within these metres
    retry: 1,                        // no spot now: tries again this soon
    push: 7.5,                       // m/s2: the most the bend it stands in may ask of the tyres at your speed
    slow: 8, hold: 12.5,             // m/s2: how hard a car may have to slow for the bends after it, and the most they may ask of it then
    lanes: 3, room: 1500, bend: 500, // the road it needs: lanes, metres of clean stretch after it, the tightest bend's radius
    keep: [1, 4.5], unseen: 1.9,   // s before and after it: hardware in its lane nearer than this puts out one that is up; s after a wave's air before which no new hardware can be there
    sure: 3, keepNear: 3.2, spare: 1.7,   // once it is less than so many s ahead, only hardware this many s after it puts it out; a new wave comes so many s later than `keep` asks, so slowing down in front of the ring never brings it nearer than that
    apart: 70, police: 1.6, after: 4.5,   // m from any other pickup, or anything lying on the road; s before it, and after it, in which no police hardware is in its lane
    take: 2.3, behind: 30, lift: 2.15,   // m: swing through it; passed by; its middle over the road
    real: 45, bigger: 0.8, most: 3.5,  // m from which it is drawn larger than it is, how fast that grows with the distance, and the most
  },
  // ---- 3. the gems
  gems: {
    line: 5,                         // gems in one Autopilot line, one gem each
    side: 2,                         // of them, how many lie off the car's own path, for the player who leans
    cash: 10,                        // in-game cash for a silver one (past the day's limit)
    // when each is hung in the ride (s): [from, what (0 one on the path, 1 the branch), the latest]; the car meets it `ahead` later
    when: [[0.15, 0, 0], [1.7, 0, 0], [2.9, 1, 4.6], [5.6, 0, 0]] as [number, number, number][],
    ahead: 2.5, apart: 0.5,          // s ahead of the car it is hung; between the branch's two
    reach: 1.75,                     // m from the car's middle: taken
    lift: 1.05, size: 0.5, pop: 0.35,   // m over the road, half its height, s to pop when taken
    see: 230,                        // m of the thread that show
    most: 64,                        // stones at once (the loop track's sweeps included)
  },
};
