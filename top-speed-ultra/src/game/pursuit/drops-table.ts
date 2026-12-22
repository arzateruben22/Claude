// Two finds in Pursuit: the Autopilot and the loop track, and the gems both pay (owner, 2026-12-21: "Make a power up to
// have auto drive as well too for like 10 seconds and let's you collect some gems too ... And make an ultra rare drop where
// it loads the ... track that we designed a while ago and you just collect gems too"; owner-refs/briefs/pursuit-drops-2026-12-21.md).
//
// EVERY number of that brief is in this one table, as the crazier Pursuit's are in table.ts (CHASE): change a number here and
// nowhere else. Seconds, metres and m/s unless the name says otherwise. The day's limits on gems are not here: they are the
// wallet's own rule (src/ultra/rules.ts FOUND), so the server keeps the same ones.

export const DROPS = {
  // ---- 3. the gems
  gems: {
    line: 5,                         // gems in one Autopilot line, one gem each
    side: 2,                         // of them, how many lie off the car's own path, for the player who leans
    cash: 10,                        // in-game cash for a silver one (past the day's limit)
  },
};
