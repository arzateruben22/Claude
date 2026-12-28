// The Golden Ribbon: Pursuit's rarest find (owner, 2026-12-21: "make an ultra rare drop where it loads the ... track that we
// designed a while ago and you just collect gems too"; owner-refs/briefs/pursuit-drops-2026-12-21.md section 2). A ribbon of gold
// peels up from the freeway; drive onto it and it carries you up over the county, round a loop, through a corkscrew, round a tower
// of light, over a gap and back down into the chase.
//
// EVERY number of it is in this one table; nothing of it is in pursuit/table.ts, and what the gems pay is the wallet's own rule
// (src/ultra/rules.ts FOUND). Seconds, metres, m/s and radians unless the name says otherwise.
const MPH = 1 / 2.236936, D = Math.PI / 180;

export const LOOP = {
  // ---- how rare (rare.ts)
  odds: 19,                                // one run in this many may meet it, decided once as the run starts (the road has no place for it in
                                           // a few of those, and a day has only one: tests/pursuit-loop.mjs, about one in 25 all told; 16 until 2026-12-27),
  heat: 5, held: 60,                       // and only once Heat 5 has been held this long. One a day at most (the Pacific day, as the gems')
  retry: 0.5,                              // s between looks for a place, once it is due

  // ---- where it stands (LoopTrack.ts place)
  at: {
    bare: [36, 120] as [number, number],   // s of Heat 5 held between which a run that may still meet it gets no new SWAT wall: one ahead would shut it out
    lead: [5.6, 8.4], near: 400, far: 720,   // it shows itself between so many s ahead, within these metres
    lanes: 3, most: 6,                     // the road it needs
    bend: 1 / 750,                         // 1/m: the tightest bend the foot and the landing may stand in,
    turn: 75 * D,                          // and how far the road may have turned between them
    foot: [-30, 330], down: [-360, 620],   // m round the foot and the landing in which the road is its own and runs on
    straight: 330, after: 1 / 2400,        // m after the landing in which it bends no more than this: you come down fast
    over: [[-10, 200], [-370, 25]],        // m round each in which nothing stands over it (a gantry, a bridge): from there on it is higher
    along: 40,                             // m between two places it tries
    lull: 8, rest: 8, spikes: 230,         // s the chase starts nothing new while it looks for its place, and s it goes on as ever after that; m free of spikes before the foot
    aside: 3.7, yield: 170,                // m from the ribbon's middle a unit beside or before you moves to, from this many m before its foot
    past: 14,                              // m: driven past it by this much, it is gone
    take: 2.9,                             // m either side of the lane's middle: the ribbon has you
    clear: 9,                              // s: the traffic keeps out of the lane while it stands there
  },

  // ---- its shape (track.ts). Lengths along it; the angles are the steepest of each piece
  shape: {
    step: 5,                               // m from one ring of the mesh to the next
    foot: 26,                              // it lies flat on the road this long,
    peel: 210, climb: 23 * D, hold: 160, crest: 190,   // lifts off, climbs, and levels out
    loop: 860, side: 27,                   // the loop: how long it is, and how far it steps aside so it clears itself
    link: 190,
    cork: 880, heart: 7.5,                 // the corkscrew: one slow roll round a line this far over the deck
    join: 130, cruise: 600,                // a straight, longer when the landing wants it
    spiral: 1240, rise: 2.8 * D, bank: 46 * D,   // once round the tower
    kick: 120, lip: 6.5 * D,
    gap: 235,                              // the flight
    dive: 940, out: 120,                   // down, and flat along the road again
    // half its width: at the road (one lane) and up there (three)
    slim: 1.72, wide: 5.5, widen: [115, 260], narrow: [285, 450],   // (narrow until it is higher than the cars beside it)
  },
  // (reduced motion: the same ride with nothing upside down: the loop is a long hill, the corkscrew a weave, the spiral an S)
  gentle: { hill: 13 * D, weave: 15, bend: 26 * D, bank: 9 * D },

  // ---- how it is driven
  ride: {
    // the speed at the end of each piece
    mph: { foot: 240, climb: 305, loop: 338, link: 372, cork: 408, join: 425, spiral: 452, kick: 470, gap: 482, dive: 526, out: 300 },
    pull: 3.2,                             // s from your own speed to the ribbon's
    land: 0.97,                            // it sets you down at this share of the car's own top speed
    slow: 0.42, slowIn: 0.22,              // the flight, in slow motion: how fast time runs, and how much of the gap it takes to come and go
    lanes: 3.3,                            // m between its three lanes
    side: 9, sideUp: 34, edge: 1.35,       // m/s and m/s2 across it, and m its rails keep you off the edge
    settle: 1.5,                           // 1/s: hands off, you drift to the nearest lane's middle
    lean: 0.055, yaw: 0.045,               // rad the car leans and turns as it changes lanes
  },
  // ---- back on the freeway
  after: { free: 6, clear: 3.4, units: 0.4 },   // s with no minimum speed; s the lane is still kept free; s to the first new unit

  // ---- the gems, in sweeps: [the piece, where in it (0..1), how many, from lane, to lane]: 40 in all, what a full
  // ride is worth by the wallet's rule. They sweep over all three lanes, so all of them is a ride well driven
  gems: [
    ['climb', 0.55, 5, 0, 1], ['loop', 0.14, 4, 1, 0], ['loop', 0.6, 4, 0, -1], ['link', 0.3, 3, -1, 0], ['cork', 0.16, 4, 0, 1], ['cork', 0.62, 4, 1, 0],
    ['spiral', 0.1, 4, 0, -1], ['spiral', 0.55, 4, -1, 0], ['gap', 0.2, 3, 0, 0], ['dive', 0.24, 5, 0, 0],
  ] as [string, number, number, number, number][],
  apart: 27, big: 1.5,                     // m between two of a sweep; how much bigger than on the road
  up: 1.15, reach: 2.05,                   // m over the deck; m from the car's middle: taken

  // ---- the picture (loop-look.ts)
  look: {
    grow: 420, unroll: 230,                // m/s it unrolls; m behind its tip it takes to rise off the road
    fade: 1.1,                             // s it takes to go when it was missed, or once you are down
    sky: [2.4, 1.6], skyFar: 0.45,         // s the violet comes and goes; how much of it while you are still on the road
    spill: 330,                            // m of your lane before its foot that lie in its light
    hoops: 7, tower: 380, far: 430,        // hoops round it; how tall the tower of light is, and how far out the lesser ones stand
    slice: 40,                             // rings made a step while you approach
  },
  cam: { back: 9.4, up: 3.1, ahead: 7, turn: 7, in: 0.7, out: 0.8, fov: 9, fovSeat: 7 },   // the view from behind; 1/s it follows the roll; s it comes and goes; degrees it widens
};
export const LMPH = MPH;
