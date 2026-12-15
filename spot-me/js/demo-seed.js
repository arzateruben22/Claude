/* Spot Me: when the demo's sample sessions happen.

   The demo board is seeded from "now", and a board that says "Today 2:00 AM" doesn't look like a gym. So the
   samples sit where real sessions do: weekday mornings 6 to 9, evenings 5 to 8, late mornings at the weekend,
   always ahead of now and spread over the week. Everything here is a pure function of (now, tz): no clock, no
   storage, no DOM, so `npm test` runs it at any hour. The sample people and their numbers live in js/api.js. */

import { instantIn, ymdIn, minutesIn, TEST_DAY } from "./levels.js";
import { addDays } from "./workouts.js";

/**
 * The demo's gyms (GYMS_CONNECT_SPEC 7). Clearly made up, so no sample person is ever shown training at a real place.
 * They live only here and in the demo backend (js/api.js), never in js/gyms-data.js, and have no position, so "Near me"
 * only ever shows real gyms at true distances. The server's id rule (g + 4) refuses an s id: they can't reach the live database.
 */
export const SAMPLE_GYMS = [
  { id: "s0001", name: "Sample Barbell Club", city: "Demo City", label: "Sample Barbell Club · Demo City" },
  { id: "s0002", name: "Sample Fitness", city: "Demo City", label: "Sample Fitness · Demo City" },
  { id: "s0003", name: "Sample Rec Center", city: "Demo Town", label: "Sample Rec Center · Demo Town" },
];
const [SB, SF, SR] = SAMPLE_GYMS.map((g) => g.label);
/** The id and key a sample gym's label stands for ({} for any other text). */
export const sampleGym = (label) => { const g = SAMPLE_GYMS.find((x) => x.label === label); return g ? { gym_id: g.id, gym_key: "id:" + g.id } : {}; };
/** Today's sample gyms in older demo stores, and the sample gym each one becomes (upgradeDemo, js/api.js). */
export const OLD_SAMPLE_GYMS = { "Forge Barbell Club": "s0001", "Iron Works, Main St": "s0002", "Riverside Fitness": "s0002",
  "Northside Community Gym": "s0003", "Campus Rec Center": "s0003" };

/** Samples never start outside open..close (minutes after midnight, gym time) or sooner than `lead` minutes from now. */
export const DEMO_HOURS = { open: 5 * 60 + 30, close: 21 * 60 + 30, lead: 30 };
/** Maya's board session starts at least this many minutes after the seed (SPEC 6.2 #5): the browser checks request it. */
export const MAYA_LEAD = 210;

const weekend = (ymd) => [0, 6].includes(new Date(ymd + "T12:00:00Z").getUTCDay());
const EVENING = [18 * 60, 18 * 60 + 30, 19 * 60, 19 * 60 + 30, 20 * 60];
const mornings = (ymd) => (weekend(ymd) ? [10 * 60, 10 * 60 + 30, 11 * 60, 11 * 60 + 30] : [7 * 60, 7 * 60 + 30, 8 * 60, 8 * 60 + 30]);

/* when: { soon: "am" | "pm", lead }  the next morning or evening slot at least `lead` minutes away (DEMO_HOURS.lead if none),
                                     today if one is left
         { d, m }               d days from today at m
         { d, am }              d days from today, early on a weekday (am) and 3½ hours later at the weekend
         { weekend: m }         the first Saturday or Sunday at least three days out
   One board session per host, as a real member can have (scan #22, KNOWN #17): the Test Day is Leo's. Maya's starts at
   least 210 minutes out (SPEC 6.2 #5, D29), so a request to her is never instant and never closes during a visit. */
const ROWS = [
  { id: "s1", host: "h1", level: "intermediate", gym: SF, when: { soon: "pm", lead: MAYA_LEAD }, focus: "Legs", want: 2, partners: ["h6"], note: "Squats then RDLs. Happy to spot and share a rack." },
  { id: "s2", host: "h3", level: "beginner", gym: SR, when: { soon: "am" }, focus: "Full body", want: 2, partners: [], note: "Still learning the bench setup. Patient people welcome." },
  { id: "s3", host: "h2", level: "advanced", gym: SB, when: { d: 1, m: 17 * 60 + 30 }, focus: "Powerlifting", want: 1, partners: ["h7"], note: "Heavy singles on bench. Need a confident spotter." },
  { id: "s4", host: "h4", level: "elite", gym: SB, when: { d: 2, am: 6 * 60 }, focus: "Olympic lifts", want: 3, partners: [], note: "Meet prep: snatch and clean & jerk doubles." },
  { id: "s5", host: "h5", level: "intermediate", gym: SF, when: { d: 3, m: 18 * 60 + 30 }, focus: "Upper", want: 2, partners: ["h1"], note: "" },
  { id: "s6", host: "h6", level: "beginner", gym: SR, when: { d: 4, m: 17 * 60 }, focus: "Arms & shoulders", want: 1, partners: [], note: "Easy session, good vibes only.", open: "women" },
  { id: "s8", host: "h7", level: "advanced", gym: SB, when: { weekend: 10 * 60 }, focus: TEST_DAY, want: 8, partners: ["h2", "h5"], note: "Monthly Test Day: weigh in, then bench, squat, deadlift singles. Mile on the track after." },
];

/** The sample board for this moment: seven sessions with their day, time and the real instant they start (ids s1 to s8,
 *  no s7: Leo's Pull became the Test Day's host). */
export function demoSessions(now, tz) {
  const today = ymdIn(now, tz), nowMin = minutesIn(now, tz);
  const place = (w) => {
    if (w.soon) {
      const slots = (ymd) => (w.soon === "am" ? mornings(ymd) : EVENING), earliest = nowMin + (w.lead || DEMO_HOURS.lead);
      const m = slots(today).find((x) => x >= earliest);
      return m == null ? { d: 1, m: slots(addDays(today, 1))[0] } : { d: 0, m };
    }
    if (w.weekend != null) { let d = 3; while (!weekend(addDays(today, d))) d++; return { d, m: w.weekend }; }
    return { d: w.d, m: w.am == null ? w.m : w.am + (weekend(addDays(today, w.d)) ? 210 : 0) };
  };
  return ROWS.map((r) => {
    const { when, ...row } = r, { d, m } = place(when), date = addDays(today, d);
    return { ...row, ...sampleGym(row.gym), date, start_min: m, tz, starts_at: instantIn(date, m, tz).toISOString() };
  });
}

/**
 * Test Days that already happened, waiting for you after sign-in: one you hosted two days ago (record results:
 * open for 7 days) and one you went to three days ago (confirm other people's, review the partners: 14 days).
 * A weekend late morning, or an evening after work.
 */
export function demoPastTestDays(now, tz) {
  const today = ymdIn(now, tz);
  return [
    { id: "td-host", host: "me", partners: ["h1", "h6", "h5"], daysAgo: 2, gym: SF },
    { id: "td-went", host: "h4", partners: ["me", "h2", "h7"], daysAgo: 3, gym: SB },
  ].map((p) => {
    const date = addDays(today, -p.daysAgo), m = weekend(date) ? 10 * 60 : 18 * 60;
    return { ...p, ...sampleGym(p.gym), date, start_min: m, starts_at: instantIn(date, m, tz).toISOString() };
  });
}

/**
 * For a demo store seeded before the gym-hours fix: an upcoming sample still sitting at an odd hour moves to
 * the slot it would get today (who joined it stays). Everything else, a member's own sessions and anything
 * already started, is returned untouched.
 */
export function retimeOddSamples(sessions, now, tz) {
  let plan = null;
  return sessions.map((s) => {
    if (!s.sample || Date.parse(s.starts_at) <= now.getTime() || (s.start_min >= DEMO_HOURS.open && s.start_min <= DEMO_HOURS.close)) return s;
    const to = (plan ||= demoSessions(now, tz)).find((r) => r.id === s.id);
    return to ? { ...s, date: to.date, start_min: to.start_min, tz: to.tz, starts_at: to.starts_at } : s;
  });
}
