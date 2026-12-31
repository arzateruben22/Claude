// One clock for the whole game (owner, 2026-12-28: "we'll just make it super fast paced day and night game"): the drive, the
// walks, the venues and the house all read this one, so the hour never jumps when you get out of the car or back in. It is
// simulated: it starts at the same time of evening every time the game is opened, runs only while you play (not on the menu,
// not paused, not with the page in the background), and has nothing to do with the device's clock.
//
// A whole day takes DAY_MINUTES real minutes: the one number to change for a faster or a slower one.
export const DAY_MINUTES = 24;
/** the hour a session starts at: about a minute and a half before the sun is down (SUNSET), at 24 minutes a day */
export const START_HOUR = 18.8;
export const SUNRISE = 6.17, SUNSET = 19.95;

// how the day's minutes are shared out, for a day of 24: the dark hours get the larger share (13.7 of 24 minutes between
// sunset and sunrise, where the clock's own share would be 10.2), and the sun's last and first hour are slow enough to watch
const SHARE: [hour: number, minutes: number][] = [[5.4, 0], [7, 2.1], [18.9, 7.7], [20.7, 2.6], [29.4, 11.6]];   // each: up to this hour, in so many minutes
const TOTAL = SHARE.reduce((a, [, m]) => a + m, 0);

/** hours into the day from its minutes (0 to TOTAL, from 5:24 AM), and back */
function hourAt(m: number): number {
  for (let i = 1; i < SHARE.length; i++) { const [h1, d] = SHARE[i], h0 = SHARE[i - 1][0]; if (m <= d || i === SHARE.length - 1) return h0 + (h1 - h0) * Math.min(1, m / d); m -= d; }
  return 0;
}
function minutesAt(hour: number): number {
  let h = hour < SHARE[0][0] ? hour + 24 : hour, m = 0;
  for (let i = 1; i < SHARE.length; i++) { const [h1, d] = SHARE[i], h0 = SHARE[i - 1][0]; if (h <= h1) return m + d * (h - h0) / (h1 - h0); m += d; }
  return m;
}

/** where the sun is at an hour, radians (azimuth from north, clockwise). The game's own path, not an almanac's: it goes through
 *  the looks the game has always had at 6:30 (Sunrise), 12:30 (Day), 19:30 (Sunset) and 23:00 (Night), and moves evenly round */
export function gameSun(hour: number): { alt: number; az: number } {
  const D = Math.PI / 180, h = hour < SUNRISE ? hour + 24 : hour;
  if (h < SUNSET) { const f = (h - SUNRISE) / (SUNSET - SUNRISE); return { alt: 58 * D * Math.sin(Math.PI * f), az: (100 + 192 * f) * D }; }
  const g = (h - SUNSET) / (24 - SUNSET + SUNRISE), az = 292 + 168 * g;
  return { alt: -33 * D * Math.sin(Math.PI * g), az: (az % 360) * D };
}

/** the hour as a Date, so what always took a moment (the sky, the walks' clocks) takes the game's as it took the device's. Its
 *  own class: Environment gives it the game's sun. A week in June in Anaheim's time, so the weekday reads right */
export class GameDate extends Date { hour = 0; day = 0; }
const SUNDAY = Date.UTC(2026, 5, 21, 7);          // Sunday 21 June 2026, 00:00 in Anaheim (UTC-7)
const at = new GameDate();

let minutes = 0, day = 0, last = -1, speed = 1;
function read() {
  const h = hourAt(minutes), over = h >= 24 ? 1 : 0;
  at.hour = h - 24 * over; at.day = (day + over) % 7; at.setTime(SUNDAY + (at.day * 24 + at.hour) * 3600e3);
}
/** put the clock somewhere (the start of a session, a test, the owner's copy); it runs on from there */
export function setGameClock(hour: number, weekday = at.day) {
  const h = ((hour % 24) + 24) % 24;
  minutes = minutesAt(h); day = (((weekday - (h < SHARE[0][0] ? 1 : 0)) % 7) + 7) % 7; read();
}
/** the game's hour and weekday now. One object, moved on in place: keep a copy, not a hold of it */
export function gameNow(): GameDate { return at; }
/** a place where it is always night (Vega & Vinnie's, vvShut.ts): while it is on, daylight runs out in a few seconds, as you drive up,
 *  and the clock waits before dawn; off, it runs on from there. One clock still: the drive and the walk never disagree */
let always = false;
export function alwaysNight(on: boolean) { always = on; }
const DUSK_DONE = 21, LATE = 3.5, FALL_S = 7;
function nightfall(seconds: number): boolean {
  if (at.hour >= DUSK_DONE || at.hour < LATE) return false;
  if (at.hour < SUNRISE - 0.9) return true;                                   // (nearly dawn: it waits)
  const left = minutesAt(DUSK_DONE) - minutes; minutes += Math.min(left, seconds * (left * 0.9 + 0.6) * 7 / FALL_S); read(); return true;
}
/** once a frame from whatever is being played (the drive, or the walk: both may, in the step between them): `now` in ms. A gap
 *  (a pause, the menu, a page put away) is no time at all */
export function runGameClock(now: number) {
  const dt = last < 0 ? 0 : Math.min(100, Math.max(0, now - last)); last = now;
  if (dt > 0 && !(always && nightfall(dt / 1000))) skipGameClock(dt / 1000 * speed);
}
/** move it on by so many real seconds of play */
export function skipGameClock(seconds: number) {
  minutes += (seconds / 60) * (TOTAL / DAY_MINUTES);
  while (minutes >= TOTAL) { minutes -= TOTAL; day = (day + 1) % 7; }
  read();
}
/** (tests) run it so many times as fast, or 0 to hold it */
export function gameClockSpeed(k?: number) { if (k !== undefined) speed = k; return speed; }
/** "7:35 PM", to the five minutes: at a game hour a minute and a half, single minutes only flicker */
export function clockLabel(hour = at.hour) {
  const m = Math.floor(hour * 12) * 5, h = Math.floor(m / 60) % 24;
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
// (the weekday a session starts on is today's: a name on a sign, nothing opens or closes by it)
setGameClock(START_HOUR, new Date().getDay());
