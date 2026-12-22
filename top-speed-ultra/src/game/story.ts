// Characters and story (owner 2026-10-21, the life half): people in OC who text you on the in-game phone. Their
// threads open as you level up, buy homes and rack up miles; some messages carry a job built from what the game already
// has (a Speed Survival score, miles on one freeway in Free Drive, an errand, a top speed). A job pays credits and
// XP when a run meets it. Races and Time Trial were removed (owner, 2026-11-08): their jobs became Free Drive miles on
// the same freeways, under the same ids, so a job already done stays done. Everyone here is fictional, ours, and written for the game's 13+ audience: no romance, no
// real people, businesses or brands. Nothing is sent anywhere; it all lives in the profile on this device.
import type { Profile } from './profile';

const MI = 1609.344;

export interface Character { id: string; name: string; role: string; where: string; colour: string }
export const CHARACTERS: Character[] = [
  { id: 'mara', name: 'Mara', role: 'Runs the tire shop under the Orangewood studio', where: 'Anaheim', colour: '#e8701a' },
  { id: 'jun', name: 'Jun', role: 'Aero engineer; tunes cars on weekends', where: 'Irvine', colour: '#3fa7d6' },
  { id: 'sal', name: 'Sal', role: 'Thirty years a courier; knows every exit in the county', where: 'Santa Ana', colour: '#d8b04a' },
  { id: 'dee', name: 'Dee', role: 'Organises the Saturday car meet in the hills', where: 'Laguna Hills', colour: '#9b6bd6' },
  { id: 'nina', name: 'Nina', role: 'Test driver for Vela, the electric carmaker', where: 'Tustin', colour: '#5fd6a8' },
];
export const characterById = (id: string) => CHARACTERS.find((c) => c.id === id);

export type Job =
  | { kind: 'survival'; score: number }
  | { kind: 'drive'; road: string; miles: number }          // Free Drive, ending on that freeway, this far in the run
  | { kind: 'top'; mph: number }                              // any mode
  // an errand (the life half's activities): Free Drive from the start of `road`, take the real exit whose sign reads
  // `exit` within `seconds` (game time; it stops while paused). key names it; what is the errand in a few words
  | { kind: 'errand'; key: string; road: string; exit: string; seconds: number; what: string };
// (homes: how many you have, the free Studio among them, so 2 is the first one bought)
// when a message shows: every condition listed must hold (and the message before it in the thread must be done or read)
// (miles: lifetime miles driven, the profile's distance)
export interface Unlock { level?: number; homes?: number; miles?: number; after?: string }
export interface Message { id: string; from: string; text: string; unlock?: Unlock; job?: Job; credits?: number; xp?: number; done?: string }

// the threads, in order within each character; `after` chains across characters
export const MESSAGES: Message[] = [
  { id: 'mara-1', from: 'mara', text: 'Hey, I saw the GT come in last night. Welcome to the block. If you ever want new rubber, I\'m downstairs. First, show me it can stretch its legs: 40 miles an hour is for the neighbours, I want to see 120.',
    job: { kind: 'top', mph: 120 }, credits: 600, xp: 150, done: 'Okay, okay. I heard that from the shop. Come by any time.' },
  { id: 'mara-2', from: 'mara', unlock: { after: 'mara-1' }, text: 'Regulars of mine swear they can hold over a hundred through traffic for a full minute. Prove them wrong. Survival, 5,000 points.',
    job: { kind: 'survival', score: 5000 }, credits: 1200, xp: 300, done: 'Five grand. They owe me lunch now.' },
  { id: 'sal-1', from: 'sal', unlock: { level: 2 }, text: 'Mara gave me your number. Old courier here. Lesson one: the 57 north of the Orangewood exit is the quiet way to Brea. Drive it, five miles, and tell me what you see.',
    job: { kind: 'drive', road: 'CA-57 North', miles: 5 }, credits: 800, xp: 250, done: 'See? Quiet. Remember it for when the 5 is a parking lot.' },
  { id: 'sal-2', from: 'sal', unlock: { after: 'sal-1', level: 3 }, text: 'Lesson two: the 241 is the toll road nobody uses at night. Here, nobody pays: the game charges no tolls. Ten miles on the 241 South.',
    job: { kind: 'drive', road: 'CA-241 South', miles: 10 }, credits: 1500, xp: 400, done: 'Ten miles of hills and nobody. That\'s the county\'s best-kept road.' },
  { id: 'jun-1', from: 'jun', unlock: { level: 3 }, text: 'Jun here, from Irvine. Mara says you\'re quick. Quick isn\'t clean. Take the 405 North out of Irvine in Free Drive, eight miles, and keep it tidy. Then I\'ll take a look at your car.',
    job: { kind: 'drive', road: 'I-405 North', miles: 8 }, credits: 2000, xp: 500, done: 'Clean lines. I\'m in. Bring it by when you want it tuned.' },
  { id: 'jun-2', from: 'jun', unlock: { after: 'jun-1', level: 5 }, text: 'Data day. I need one long, steady trace: twelve miles in Free Drive, ending on the 5 South. Smooth throttle, no lifts.',
    job: { kind: 'drive', road: 'I-5 South', miles: 12 }, credits: 3000, xp: 700, done: 'Twelve. Your throttle trace looks like a ruler. Good.' },
  { id: 'dee-1', from: 'dee', unlock: { homes: 2 }, text: 'Heard you got a place. Congrats! Saturday nights we meet up in the hills. No street racing, just cars and coffee. Bring the car up the 241 North, six miles in Free Drive, and you\'re on the poster.',
    job: { kind: 'drive', road: 'CA-241 North', miles: 6 }, credits: 3500, xp: 800, done: 'Poster\'s printing. Everyone wants to see the car now.' },
  { id: 'sal-3', from: 'sal', unlock: { after: 'sal-2', level: 6 }, text: 'Last lesson. The 5 North through the middle of Santa Ana, eight miles in Free Drive. That\'s a courier\'s commute.',
    job: { kind: 'drive', road: 'I-5 North', miles: 8 }, credits: 4000, xp: 900, done: 'You drive like I used to. Better, honestly. Don\'t tell anyone I said that.' },
  { id: 'nina-1', from: 'nina', unlock: { level: 8 }, text: 'Nina here, test driver at Vela. Jun sent me your traces. We\'re looking at drivers for the E. Show me endurance: fifteen miles in Free Drive, ending on the 91 East toward Riverside.',
    job: { kind: 'drive', road: 'CA-91 East', miles: 15 }, credits: 6000, xp: 1200, done: 'Fifteen miles without a lift. The E\'s in the showroom whenever you\'re ready.' },
  { id: 'jun-3', from: 'jun', unlock: { after: 'jun-2', level: 10 }, text: 'New aero package idea. I need someone to see 200. Any car, any road, just don\'t hit anything.',
    job: { kind: 'top', mph: 200 }, credits: 8000, xp: 1500, done: '200! The numbers check out. You just made my whole month.' },
  { id: 'dee-2', from: 'dee', unlock: { after: 'dee-1', miles: 100 }, text: 'A hundred miles on the clock and counting. The meet wants a demo: Survival, 25,000. Clean passes only, people are watching.',
    job: { kind: 'survival', score: 25000 }, credits: 10000, xp: 2000, done: 'They\'re still talking about it. You\'re a regular now.' },
  // errands: real exits, the clock set for about 50 mph on average (traffic allowing)
  { id: 'sal-e1', from: 'sal', unlock: { after: 'sal-1' }, text: 'Got a parcel for a print shop in Brea that has to be there before they close. 57 North, off at Imperial Highway. Six minutes.',
    job: { kind: 'errand', key: 'brea-print', road: 'CA-57 North', exit: 'Imperial Highway', seconds: 360, what: 'a parcel for a print shop in Brea' }, credits: 1400, xp: 350, done: 'Signed for. They said you were early. Nobody\'s ever early.' },
  { id: 'mara-e1', from: 'mara', unlock: { after: 'mara-2' }, text: 'A customer\'s stuck on Dyer Road with a flat and the wrong spare. 55 South, Dyer Road exit, four and a half minutes. The tire\'s in your trunk, don\'t ask how.',
    job: { kind: 'errand', key: 'dyer-tyre', road: 'CA-55 South', exit: 'Dyer Road', seconds: 270, what: 'a tire for a customer on Dyer Road' }, credits: 1600, xp: 400, done: 'She sent a photo of the car rolling again. You\'re a hero on the shop\'s group chat.' },
  { id: 'jun-e1', from: 'jun', unlock: { after: 'jun-1' }, text: 'I left the sensor kit at home and the tunnel slot is in five and a half minutes. 405 South, Jamboree Road. Please.',
    job: { kind: 'errand', key: 'jamboree-kit', road: 'I-405 South', exit: 'Jamboree Road', seconds: 330, what: 'a sensor kit for the wind tunnel' }, credits: 2200, xp: 500, done: 'Made the slot with a minute to spare. The data is gorgeous.' },
  { id: 'sal-e2', from: 'sal', unlock: { after: 'sal-2' }, text: 'Florist\'s van broke down in Irvine and there\'s a wedding at noon. Flowers are in the back. 5 North to Jamboree Road, seven minutes. Smooth on the brakes.',
    job: { kind: 'errand', key: 'jamboree-flowers', road: 'I-5 North', exit: 'Jamboree Road', seconds: 420, what: 'flowers for a wedding' }, credits: 2600, xp: 600, done: 'Not one petal on the floor. The bride\'s mother wants your number. I said no.' },
  { id: 'dee-e1', from: 'dee', unlock: { after: 'dee-1' }, text: 'Coffee run for the meet! The urns are full and they\'re waiting in Laguna. 73 South, Glenwood Drive, eight minutes.',
    job: { kind: 'errand', key: 'glenwood-coffee', road: 'CA-73 South', exit: 'Glenwood Drive', seconds: 480, what: 'coffee for the meet' }, credits: 3000, xp: 700, done: 'Hot coffee, happy people. You\'re on coffee duty for life.' },
  { id: 'nina-e1', from: 'nina', unlock: { after: 'nina-1' }, text: 'Our test rig\'s charger is at Gypsum Canyon and the E is sitting at four percent. 91 East, eight minutes, Gypsum Canyon Road.',
    job: { kind: 'errand', key: 'gypsum-charger', road: 'CA-91 East', exit: 'Gypsum Canyon Road', seconds: 480, what: 'a charger for the test rig' }, credits: 4500, xp: 900, done: 'Plugged in at three percent. Cutting it fine is a skill. Don\'t make it a habit.' },
  { id: 'mara-3', from: 'mara', unlock: { after: 'mara-2', homes: 3 }, text: 'Three homes? Look at you. Don\'t forget where you started: the studio\'s still yours, and my door\'s still open.' },
];

// the story's state is on the profile (Profile.story): jobs done, and messages read
export type StoryState = Profile['story'];
const storyOf = (p: Profile): StoryState => p.story;

function unlocked(m: Message, p: Profile, level: number, st: StoryState) {
  // a message you've read or done stays in its thread (Dee's, for someone who bought the Studio before it was free)
  if (st.done.includes(m.id) || st.read.includes(m.id)) return true;
  const u = m.unlock ?? {};
  if (u.level && level < u.level) return false;
  if (u.homes && p.homes.length < u.homes) return false;
  if (u.miles && (p.distance || 0) / MI < u.miles) return false;
  if (u.after) { const prev = MESSAGES.find((x) => x.id === u.after); if (prev && (prev.job ? !st.done.includes(prev.id) : !st.read.includes(prev.id))) return false; }
  return true;
}
// Weekly events (activities): simulated meets at set times of the device's week, hosted by the story's characters.
// While one is on, its invitation is a message (id: event@week) with an errand to get there; each pays once a week.
// Nothing here is a real event or a gathering of real players (the live server's crews are its own feature).
export interface WeeklyEvent { id: string; from: string; name: string; day: number; start: number; end: number; level: number; text: string; job: Job; credits: number; xp: number; done: string }
export const EVENTS: WeeklyEvent[] = [
  { id: 'cars-coffee', from: 'dee', name: 'Cars & Coffee', day: 6, start: 7, end: 11, level: 2, credits: 2000, xp: 500,
    text: 'Cars & Coffee is on in the hills until 11. Come through: 73 South, Glenwood Drive. Park nice, there\'ll be kids looking.',
    job: { kind: 'errand', key: 'meet-cars-coffee', road: 'CA-73 South', exit: 'Glenwood Drive', seconds: 900, what: 'Cars & Coffee in the hills' }, done: 'You made it! Grab a coffee. The GT already has a crowd.' },
  { id: 'friday-meet', from: 'dee', name: 'Friday Night Meet', day: 5, start: 19, end: 23, level: 3, credits: 2500, xp: 600,
    text: 'Friday meet at the canyon lot tonight, till 11. 91 East, Weir Canyon Road. Lights on, music low, no burnouts.',
    job: { kind: 'errand', key: 'meet-friday', road: 'CA-91 East', exit: 'Weir Canyon Road', seconds: 900, what: 'the Friday night meet' }, done: 'Look who showed up. Best-looking car here tonight, don\'t let it go to your head.' },
  { id: 'sunday-run', from: 'jun', name: 'Sunday Canyon Run', day: 0, start: 8, end: 12, level: 4, credits: 1800, xp: 450,
    text: 'Sunday run, before the toll road gets busy. Ten easy miles on the 241 South with me. No timing, just driving.',
    job: { kind: 'drive', road: 'CA-241 South', miles: 10 }, done: 'That\'s how a Sunday should start.' },
];
// the week an event belongs to (local time): its Monday's date, so every phone in a timezone agrees
function weekOf(d: Date) { const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); return `${m.getFullYear()}-${m.getMonth() + 1}-${m.getDate()}`; }
export function eventsNow(now = new Date()) {
  const h = now.getHours() + now.getMinutes() / 60;
  return EVENTS.filter((e) => now.getDay() === e.day && h >= e.start && h < e.end);
}
function eventMessages(level: number, now = new Date()): Message[] {
  return eventsNow(now).filter((e) => level >= e.level).map((e) => ({ id: `${e.id}@${weekOf(now)}`, from: e.from, text: `${e.name} · ${e.text}`, job: e.job, credits: e.credits, xp: e.xp, done: e.done }));
}

// the messages you have, newest last: the story's, then any event on right now
export function inbox(p: Profile, level: number, now = new Date()) { const st = storyOf(p); return [...MESSAGES.filter((m) => unlocked(m, p, level, st)), ...eventMessages(level, now)]; }
export function unread(p: Profile, level: number, now = new Date()) { const st = storyOf(p); return inbox(p, level, now).filter((m) => !st.read.includes(m.id)).length; }
// the people you've heard from
export function contacts(p: Profile, level: number) { const from = new Set(inbox(p, level).map((m) => m.from)); return CHARACTERS.filter((c) => from.has(c.id)); }

export function jobText(j: Job) {
  switch (j.kind) {
    case 'survival': return `Survival: score ${j.score.toLocaleString()}`;
    case 'drive': return `Free Drive: ${j.miles} miles on the ${j.road}`;
    case 'top': return `Reach ${j.mph} mph`;
    case 'errand': return `Errand: the ${j.exit} exit off the ${j.road}, within ${Math.floor(j.seconds / 60)}:${String(j.seconds % 60).padStart(2, '0')}`;
  }
}

// what a finished run settles: every open job in the inbox that it meets is done and paid. Returns the messages paid.
export interface RunFacts { mode: string; score: number; distance: number; top: number; road: string; errands?: string[] }
const MPH = 2.236936;
export function meets(j: Job, r: RunFacts) {
  switch (j.kind) {
    case 'survival': return r.mode === 'survival' && r.score >= j.score;
    case 'drive': return r.mode === 'free' && r.road === j.road && r.distance / MI >= j.miles;
    case 'top': return r.top * MPH >= j.mph;
    case 'errand': return !!r.errands?.includes(j.key);
  }
}
export function settle(p: Profile, level: number, r: RunFacts, now = new Date()): Message[] {
  const st = storyOf(p), paid: Message[] = [];
  for (const m of inbox(p, level, now)) if (m.job && !st.done.includes(m.id) && meets(m.job, r)) { st.done.push(m.id); paid.push(m); }
  return paid;
}

// A delivery happens during Free Drive. Leave score, speed and distance jobs
// untouched until the player chooses to end the run.
export function settleErrand(p: Profile, level: number, key: string, now = new Date()): Message | undefined {
  const story=storyOf(p);
  const message=inbox(p,level,now).find(m => m.job?.kind==='errand' && m.job.key===key);
  if (!message || story.done.includes(message.id)) return;
  story.done.push(message.id);
  return message;
}
