// Pursuit, crazier with every heat (owner, 2026-12-21: "it should escalate heat levels very quickly so the user can get to
// level 5 and try to keep it at that pace of being followed ... with Every heat level, make the police chase get crazier
// and crazier"; owner-refs/briefs/pursuit-crazier-2026-12-21.md).
//
// EVERY number of that brief is in this one table: change a number here and nowhere else. The arrays are read by the
// heat (index 0 unused). Speeds in mph where the name says so, else metres, seconds and m/s. They were tuned with the
// bots of tests/max-heat-runs.mjs (200 runs each); the results are in PROJECT_OC_PROGRESS.md. The speed floors (75, 100,
// 125, 150, 175 mph) are the owner's own and stay in Game.ts (FLOOR_MPH).

export const CHASE = {
  // ---- 1. the heat bar: 1.0 at the start, 5.0 is Heat 5 (owner, 2026-12-25: "make each heat level like 20% longer to
  // reach": every time here is 1.2 times what it was, everything that fills the bar the old number divided by 1.2)
  bar: {
    slow: 90,                        // s from Heat 1 to Heat 5 on time alone: never slower than this
    over: 0.0115 / 1.2,              // more a second for being over the floor ...
    overMore: 0.012 / 1.2, overMph: 30,    // ... and up to this much again at this many mph over it
    pass: 0.015 / 1.2, near: 0.045 / 1.2,  // a clean pass, a near miss
    thread: 0.08 / 1.2, threadGap: 2.6, threadS: 0.5,   // passing close between two cars: both sides under threadGap m within threadS s
    nitro: 0.1 / 1.2, chain: 0.16 / 1.2,   // taking a nitro; one that chains
    minHeat: 9,                      // s a heat lasts at least, however well you drive (each step has to be felt)
    back: 12,                        // s back from Heat 4 to Heat 5 on time alone, after it cooled
    backFrom: 4.0,                   // the bar just after cooling
    arrive: 3,                       // s: a new heat's units are on the road within this
  },
  // holding Heat 5: the clock, the score of each second, and losing them
  hold: {
    follow: 60,                      // m: a unit this close behind makes each second worth more
    grow: 0.25, fade: 0.12, most: 5, // the second's worth: grows this much a second while followed, falls back when not, at most x5 (the HUD shows it)
    lose: 150,                       // m: nobody within this behind you (or beside you) and they are losing you ...
    cool: 12, warn: 4,               // ... for this long it cools to Heat 4; the warning shows after `warn` s
    points: 8,                       // points a second for each heat (as before)
    see: 260, look: 3.2,             // m: the cars ahead of a siren pull over from this far; s: how far ahead a unit looks for a way round them
    outrun: 1.05,                    // at Heat 5 a unit's own top speed, as a share of your car's: faster than that and they fall back
  },
  still: [0, 0, 0, 1.5, 2.2, 3],     // s: how close (at the speed you close on them) nobody moves over in front of you any more: fast, but fair
  // ---- 2. the police, by heat
  units: [0, 1, 3, 5, 6, 8],         // the most units out at once, front and back
  tail: [0, 1, 3, 2, 2, 3],          // of them, how many stay on your tail
  level: [0, 1, 1, 1, 2, 3],         // of the tail, how many come right up to you at once: to your bumper, or beside you to box you in
  turn: [0, 0, 7, 7, 8, 8], rest: [0, 0, 5, 4, 3, 2.5],   // s a unit has its turn; s nobody does after it
  suv: [0, 0, 0, 0.5, 0.7, 0.8],     // how many of the tail are the heavy SUVs that nudge
  every: [0, 5, 4, 4, 2.5, 1],       // s between reinforcements on your tail
  behind: [55, 95] as [number, number],   // m behind: where reinforcements join (the first of a heat: 40 to 55)
  first: [40, 55] as [number, number],
  bust: [0, 0.9, 0.9, 0.9, 1.3, 3.3],     // how fast the Busted meter fills: just under the pace it ends the run in about 3 s, twice as fast at a standstill (the owner, 2026-12-01); at Heat 5 a second's hesitation with a unit on you costs more
  bustM: [0, 25, 25, 25, 30, 48],    // m: a unit this close is on you
  pace: [0, 85, 85, 95, 105, 125],    // mph: the speed to hold with a unit on you (never over the floor); under it the meter fills (up 25 with the floors, 2026-12-25)
  drop: 170,                         // m: a unit this far behind gives up
  hang: 48,                          // m: how far back the tail hangs in a breath
  // the traffic's speed at each heat (Heat 4 and 5: Game.ts, HEAT4_TRAFFIC and HEAT5_TRAFFIC); it eases in over the last `paceIn` of a heat's bar
  paceIn: 0.7,
  thin: [0, 1, 1, 1, 1, 0.6],            // the traffic left on the road, as a share of the run's own: people get out of the way
  waves: {
    breath: [4, 6] as [number, number],   // s of air after a hard moment
    eta: [0, 0, 0, 9, 8.9, 8.3],         // s from a formation showing up ahead to meeting it
    etaHard: 1.1,                    // ... less this much once Heat 5 has been held for `hardAt` s
    hardAt: 110,
    lane: [0, 0, 0, 2.4, 2.4, 2.4],  // s a driver is given for each lane to the way through
    read: 2.4,                       // s from the end of the air to the next hard moment, at least: time to read it
    ahead: 360, slowest: 18,         // m: where a formation shows up (its lights come on); m/s: the slowest it drives in front of you
    close: [16, 58] as [number, number],  // m/s: how fast you may close on it
    clear: 170,                      // m before it: its open lane is kept clear of traffic this far back
    gapTwo: 0.7,                     // how often a roadblock leaves two lanes open instead of one
    lock: 3.5,                       // s before: the open lane no longer changes
    stripGap: 2.6,                   // s from one row to a spike strip after it, at least
    // the armoured truck keeps to your lane (at truckTrack m/s) until truckSet s out, then stays in the one it is in and
    // brakes there at truckG m/s2 for truckS s once you are truckLead s from it; the wedge closes its middle wedgeLead s before you are there, at wedgeRate m/s
    truckSet: [0, 0, 0, 0, 4.6, 4.2], truckLead: [0, 0, 0, 0, 3, 2.5], truckG: [0, 0, 0, 0, 5.5, 7.2], truckS: 2.2, truckTrack: 2.4,
    wedgeLead: [0, 0, 0, 0, 3.2, 3.15], wedgeRate: 2.6,
  },
  // ---- 3. spikes
  spikes: {
    sit: 6, of: 20, sum: 10,         // s in the far left at a stretch; or `sum` of the last `of`
    ahead: [200, 280] as [number, number], lead: 3.5,   // m ahead, about this many s at your speed
    sooner: 0.75, soonest: 3, forgive: 25,              // each time back: the wait shrinks to this share, never under `soonest` s; after `forgive` s away it grows back
    shoulderFrom: 4,                 // from this heat the strip covers the shoulder beside the lane too
    deep: 1.2,                       // m: the strip, along the road
    flat: 4,                         // s the tyres are gone
    top: 0.6,                        // the top speed left, of the car's own
    drag: 10, ease: 1.6,             // m/s2: how hard the car slows to it, at most, and per m/s it is still over
    pull: 25,                        // m/s2: the most an engine can put against it that is taken off too (rims put no power down)
    wobble: 0.55, wobbleHz: 1.7,     // rad/s2 of yaw and its beat: held with the wheel
    grip: 0.84,
    immune: 1.5,                     // s after: the new rubber can't be hit
    meter: 0.4, meterMost: 0.62,     // with a unit on you and the tyres gone the Busted meter creeps up this fast, never past this share of it
    free: 7,                         // s with no minimum speed from the hit (the 4 s flat and the way back up)
    flares: 5,                       // red flares before a strip
    // hiding pays nothing: once the first strip has gone down for it (the lesson), after `idle` s in the far left there are no
    // points, no worth and no clock until you are out of it; the HUD says so. Time outside counts double against it
    idle: 3, idleMost: 8,
    // keep going back to hide and it stops being a price you can pay: from the `again`th strip hit while hiding (by heat), the car
    // slows to againTop of the speed it had (never quicker than `top`), the Busted meter may fill to the end with a unit
    // on you, and there is a minimum speed again after `againFree` s; `againForget` s without such a hit and it starts over
    again: [0, 4, 4, 4, 4, 2],         // (which one that is, by heat: a beginner who hides is told more than once before he pays)
    againTop: 0.6, againMost: 1, againFree: 6, againForget: 60,
    // ... and each one costs more than the last: `longer` s more on the rims (at most `longest`), `lower` less of the speed
    // (down to `lowest`), and the units close in: one within `againM` m is on you
    longer: 1, longest: 9, lower: 0.08, lowest: 0.36, againM: 120,
    wideFrom: 2,                     // and from this strip on it reaches into the second lane as well (where there are four or more)
  },
  // a fast car in the far left lane now and then
  fast: { every: [20, 32] as [number, number], ahead: 0.75, share: 0.74, mph: [85, 140] as [number, number] },
  // every car's tyres at very high speed: from 80 mph, all of it at 134 (m/s), never on top of the nitro's
  planted: { from: 36, full: 60, grip: 1.2, bend: 0.8 },   // (bend: CarPhysics.bend)
  // ---- 4. nitro
  nitro: {
    every: [12, 16] as [number, number], first: [7, 10] as [number, number],   // s from one coming along to the next
    lead: 5, near: 170, far: 470,    // about this many s ahead, within these metres
    take: 1.85,                      // m either side of its middle: swing through it
    burn: 3,                         // s
    push: 9.5, more: 2.2,            // m/s2 of push; each link of a chain adds
    glow: 3,                         // s after it that the grip stays
    grip: 1.45,                      // the tyres' grip while it burns: at that speed the wheel still answers
    mph: 60, moreMph: 25,            // mph over the car's own top speed; each link of a chain adds
    chain: 2.5, links: 3,            // s after a burn that the next still chains; the most links
    pair: 0.3, pairS: 2.1,           // how often two come in a row, and s between them
    fast: 34,                        // m/s: how much faster you are taken to be after one, when the road behind it is judged
    bendG: 5, bendCost: 0.8,         // m/s2: a sweep this easy is no reason to look elsewhere; each one more is worth this much of a dare less
    clear: 4,                        // s of open road (or an open lane beside it) after taking one
  },
  // ---- the searchlight and the jets (their rules; the pictures come later)
  light: {
    from: 4, r: [0, 0, 0, 0, 8, 10], // from this heat; its radius (m)
    lag: 0.9, speed: 6.5,            // how it follows you: seconds behind, m/s at most
    lock: [0, 0, 0, 0, 0.8, 0.4],    // s on you before it locks
    shake: [0, 0, 0, 0, 2.7, 2.9],   // m off you sideways: shaken: a hard weave of about a lane and a half; one plain lane change is not enough
    lost: [0, 0, 0, 0, 7, 4],        // s it is lost for
    truck: 0.5,                      // s in a truck's shadow that lose it
    close: 1.35, dark: 0.7,          // the units' closing speed inside it, and while it is lost
  },
  jets: {
    first: [12, 18] as [number, number], every: [35, 50] as [number, number],
    warn: 3,                         // s ahead: the radio line and the roar
    open: 6,                         // s the traffic keeps to the shoulders
    slow: 0.72,                      // and its speed meanwhile
    hang: 4,                         // s the units back off
    shake: 0.75, kick: 0.12,         // the camera's shake (none with reduced motion) and the car's own twitch (rad/s of yaw)
    reach: 620,                      // m ahead the traffic parts
    // the golden run: over the floor with a unit within `near` m from the call to the boom (`miss` s of it may fail), and for
    // `open` s each second is worth hold.most
    near: 90, miss: 0.6,
  },
  // ---- the SWAT wall at Heat 5 (owner, 2026-12-27: "for level 5 heat, let's make it where a swat team appears on the outer left
  // side barricading as a swat team every mile or so to make the game mode harder and if they bump into it, game over"): Wall.ts
  swat: {
    from: 5,
    every: [0.9, 1.2] as [number, number], first: [0.8, 1.1] as [number, number],   // miles from one to the next; from Heat 5's start to its first
    ahead: 1250,                     // m: one takes its place at least this far ahead of you, out of sight
    long: 22, wide: 3, high: 2.9,    // m: along the road; into the far left lane (it is 3.66 wide), from the barrier on the left over the shoulder; its trucks
    see: 720, gone: 420,             // m: seen from here on (one you have not seen leaves when the heat cools); this far behind you it packs up
    // s ahead at your speed it is called: its lights come up, the radio, the mark on the HUD. Within these metres; `slow` s more under `fps` frames a second
    call: 5.2, callM: [330, 760] as [number, number], slow: 1, fps: 40,
    shave: 0.9,                      // m: past it closer than this is a near miss, as past a car
    out: 600, outS: 8, brake: 5,     // m before it, or s at a car's own speed, from where nobody drives in the far left lane; m/s2: how one that can't get out slows
    apart: 1.5, drag: 1, lane: 6,    // s from it to a row, at least; s more before it for what a row takes longer than planned; s round it in which the far left is never the way a row leaves open
    quiet: 4,                        // s after its radio line in which no other comes: a row that follows it is still called
    calm: 3, both: 4,                // s from it to the jets and to spikes put down on their own, at least; s from it to a row in which the HUD shows the two as one danger
    items: [500, 60] as [number, number],   // m before it to m past it: nothing to pick up in the far left lane
    // where it may stand: m from a ramp on the left and one on the right, from the road's end; its bend and the bend of the last
    // `sight` m before it (rad), m clear of anything over the road, m the road may stand over the ground (a bridge)
    clear: { left: 350, right: 140, end: 700, bend: 1 / 900, turn: 0.35, sight: 560, over: 45, deck: 2.5 },
    berth: 0.4, give: 4.5,           // the Autopilot: m of room it leaves beside it; s more of clear road than usual before it gives the car back in that lane
    past: 60, grace: 3,              // (the app's continue) you are put back this many m past it, and for so many s no crash ends the run
  },
  // ---- Heat 5's interceptor (Cutter.ts): s from one to the next; m behind you it starts, m in front it swings in, m/s faster than you
  // it comes past, m/s across; m/s2 of its brakes, and s at most; m ahead a lane beside you has to be free; s it has to get by; s of quiet it makes sure of;
  // s clear of a SWAT wall; s the next wave waits at least; s it looks for a way past you before it leaves it
  cut: { every: [5, 8] as [number, number], back: 45, front: 7, faster: 20, lat: 5.2, g: 10, brake: 3.4, side: 40, give: 6, air: 5, wall: 9, hold: 1, look: 4 },
  // ---- 5. the radio line under the heat stars
  radio: { show: 2, gap: 8, first: 1.2, shout: 2.6, again: 30 },   // first: s into the run for its opening line; shout: s Heat 5's shouted one has to itself; again: s from one shout to the next, at least
  // ---- Heat 6 (owner, 2026-12-29: "minimum speed is 225 mph and you can't break anymore", "after a minute on heat 5"): the heat's own
  // number stays 5 for the police's tables; Chase.six says it is on. It never cools: it ends with the run
  six: {
    after: 60, mph: 225,             // s at Heat 5 before it comes; the minimum speed
    push: 9, over: 10, free: 7,      // m/s2 of push up to `over` mph past the minimum; s without the minimum as it begins
    grace: 6,                        // s under the minimum before the meter fills
    pace: 2.35, thin: 0.43, ease: 5, // the traffic's own pace and share, and s it takes to get there
    jets: [16, 24] as [number, number], worth: 1.5,   // s between the low passes; what a second is worth against Heat 5's
    // the parked police (Parked.ts): s from one row to the next as it begins and `ramp` s later; m ahead one takes its place, m behind it leaves,
    // m from a road's end and from a SWAT wall; `wide`: how often a row leaves one lane more, at first; `swat`: how often a truck stands in it;
    // m one stands behind the next; rad it is turned; `see`: s ahead the HUD shows its lanes; the walls' own miles from one to the next here
    park: { every: [3.5, 2.35] as [number, number], ramp: 22, from: 3.8, ahead: 950, gone: 90, end: 500, wall: 210, wide: 0.35, swat: 0.6, step: 5, turn: 0.5, see: 3.4, walls: [0.45, 0.62] as [number, number] },
    // the ones that come at you, the wrong way: how often a row does, from `after` s into it; their m/s; s from you they stand on their brakes, m/s2 of it;
    // m of room one needs to a car in its lane, or it stops there; m it keeps to the row or the wall before it;
    // s from you one of them swings over into your lane, if that is not the one the row keeps open, and m/s across: the lane it leaves is open then
    charge: { share: 0.5, after: 7, v: 24, stop: 0.6, g: 14, room: 48, short: 110, turn: 3.3, lat: 4.2 },
    // its words, one after the other as the voice says them: s into it each slams in (1 s later it fades out softly: styles.css), and s they are gone
    words: [[0.5, 'UNSTOPPABLE'], [1.45, 'HEAT'], [2.5, "THERE'S NO"], [2.9, 'GOING'], [3.2, 'BACK']] as [number, string][], wordsOut: 5,
    sky: 2.5, roar: 3.8, thought: [5, 7.3] as [number, number],   // s into it: the jets set off and the view opens; they are heard (the voice is out by then); the driver's bubble, from and to
  },
  // ---- Anaheim's streets: the same ladder, scaled to them
  street: {
    floor: 30,                       // mph: over it the bar fills faster, as over the freeway's floor (nothing is lost under it)
    units: [0, 1, 2, 3, 3, 4],       // units on you; from Heat 3 some are SUVs (`suv` above)
    every: 4, back: [60, 85, 110],   // s between them; m behind you, out of sight
    quicker: 1.4,                    // m/s a unit's cruise gains with each heat
    spikes: { ahead: [45, 75] as [number, number], every: [11, 15] as [number, number], from: 3, mph: 21, flat: 3, clear: 24 },   // one of your two lanes, the other clear of cars for `clear` m
    nitro: { first: 8, every: [18, 24] as [number, number], burn: 1.6, push: 5, mph: 25, ahead: [45, 90] as [number, number], after: 45 },   // (mph more than you had when you took it; at least `after` m of street behind it before the next stop line)
    truck: { from: 4, every: [16, 22] as [number, number], ahead: [80, 60, 100], mph: 17, secs: 9 },   // the armoured truck in front of you in your lane; the other lane is free
    light: { r: 6, shake: 2.6 },
    jets: { open: 5, pull: 1.5 },    // the traffic pulls to the curb this far (m) and slows
    breath: 4,                       // s between two of these, at least
  },
};
export type ChaseTable = typeof CHASE;
