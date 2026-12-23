// The story's logic without a browser (node --experimental-strip-types tests/story.mjs): which messages open when,
// the weekly events by the device's day and hour, and that a job is paid once (an event once a week).
import { inbox, unread, settle, settleErrand, MESSAGES, EVENTS, meets } from '../src/game/story.ts';

let fails = 0;
const ok = (c, msg) => { console.log(`  ${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const profile = (o = {}) => ({ homes: [], distance: 0, story: { done: [], read: [] }, ...o });
const sat9 = new Date(2026, 9, 24, 9, 0), sat12 = new Date(2026, 9, 24, 12, 0), fri20 = new Date(2026, 9, 23, 20, 30), sun9 = new Date(2026, 9, 25, 9, 0), nextSat9 = new Date(2026, 9, 31, 9, 0);
const tue = new Date(2026, 9, 20, 15, 0);

// a fresh driver at level 1 on a Tuesday afternoon: only Mara's first message
const p0 = profile();
ok(inbox(p0, 1, tue).map((m) => m.id).join() === 'mara-1', `fresh, level 1: ${inbox(p0, 1, tue).map((m) => m.id).join()}`);
ok(unread(p0, 1) >= 1, 'it is unread');
// chains: Mara's second needs her first done; Sal opens at level 2; Dee needs a home
const p1 = profile({ story: { done: ['mara-1'], read: ['mara-1'] } });
const ids1 = inbox(p1, 2, tue).map((m) => m.id);
ok(ids1.includes('mara-2') && ids1.includes('sal-1') && !ids1.includes('dee-1'), `after mara-1 at level 2: ${ids1.join()}`);
// (the Studio is everyone's from the start: nobody is congratulated on it, the first home bought opens the thread)
const inboxOf = (o) => inbox(profile(o), 1, tue).map((m) => m.id).join();
ok(inboxOf({ homes: ['orangewood'] }) === 'mara-1', `the free Studio alone: ${inboxOf({ homes: ['orangewood'] })}`);
ok(unread(profile({ homes: ['orangewood'] }), 1, tue) === 1, 'a new player starts with one unread message');
ok(inboxOf({ homes: ['orangewood', 'old-towne'] }) === 'mara-1,dee-1', 'the first home bought opens Dee\'s thread');
ok(inboxOf({ homes: ['orangewood'], story: { done: [], read: ['dee-1'] } }).includes('dee-1'), 'a message already read stays in its thread');
// every job's message has credits, every errand a key, and every chain points at a real message
ok(MESSAGES.every((m) => !m.job || (m.credits ?? 0) > 0), 'every job pays');
ok(MESSAGES.every((m) => !m.unlock?.after || MESSAGES.some((x) => x.id === m.unlock.after)), 'every chain points at a real message');
const keys = [...MESSAGES, ...EVENTS].map((m) => m.job).filter((j) => j?.kind === 'errand').map((j) => j.key);
ok(new Set(keys).size === keys.length, `errand keys unique (${keys.length})`);

// events by day and hour (local time)
const ev = (d, lvl = 5) => inbox(profile(), lvl, d).filter((m) => m.id.includes('@')).map((m) => m.id.split('@')[0]);
ok(ev(sat9).join() === 'cars-coffee', `Saturday 9:00: ${ev(sat9).join()}`);
ok(ev(sat12).length === 0, `Saturday 12:00: ${ev(sat12).join() || 'none'}`);
ok(ev(fri20).join() === 'friday-meet', `Friday 20:30: ${ev(fri20).join()}`);
ok(ev(sun9).join() === 'sunday-run', `Sunday 9:00: ${ev(sun9).join()}`);
ok(ev(sat9, 1).length === 0, 'Cars & Coffee waits for level 2');

// A mid-drive delivery pays only the accepted job, with the same inbox gates.
const courier=profile({story:{done:['sal-1'],read:[]}});
ok(!settleErrand(profile(),1,'brea-print',tue),'locked errands cannot be settled');
const paid=settleErrand(courier,2,'brea-print',tue);
ok(paid?.id==='sal-e1' && paid.credits===1400 && paid.xp===350 && courier.story.done.join()==='sal-1,sal-e1','delivery grants exactly the agreed job');
ok(!settleErrand(courier,2,'brea-print',tue) && !settle(courier,2,{mode:'free',score:0,distance:0,top:0,road:'CA-57 North',errands:['brea-print']},tue).length,'retry and end of drive cannot pay twice');
const meetup=profile();
ok(settleErrand(meetup,5,'meet-cars-coffee',sat9) && !settleErrand(meetup,5,'meet-cars-coffee',sat9) && settleErrand(meetup,5,'meet-cars-coffee',nextSat9),'instant delivery preserves weekly reset');
// paid once: a run that meets an event's errand pays it this week, not again this week, and again next week
const p2 = profile();
const run = { mode: 'free', score: 0, distance: 15000, top: 30, road: 'CA-73 South', errands: ['meet-cars-coffee'] };
const a = settle(p2, 5, run, sat9).map((m) => m.id.split('@')[0]);
const b = settle(p2, 5, run, sat9).length;
const c = settle(p2, 5, run, nextSat9).map((m) => m.id.split('@')[0]);
ok(a.join() === 'cars-coffee' && b === 0 && c.join() === 'cars-coffee', `Cars & Coffee paid: this week ${a.join()}, again ${b}, next week ${c.join()}`);
// Races and Time Trial are gone (owner, 2026-11-08): no job asks for either, the jobs that were races are Free Drive
// miles on the same freeways, and Dee's demo opens on 100 lifetime miles instead of five race wins
const kinds = [...MESSAGES, ...EVENTS].map((m) => m.job?.kind).filter(Boolean);
ok(!kinds.includes('race') && !kinds.includes('time'), `job kinds: ${[...new Set(kinds)].join(', ')}`);
ok(MESSAGES.every((m) => !('racesWon' in (m.unlock ?? {}))), 'nothing unlocks on race wins');
const jun1 = MESSAGES.find((m) => m.id === 'jun-1').job;
ok(meets(jun1, { mode: 'free', score: 0, distance: 8.1 * 1609.344, top: 40, road: 'I-405 North' }) && !meets(jun1, { mode: 'survival', score: 0, distance: 8.1 * 1609.344, top: 40, road: 'I-405 North' })
  && !meets(jun1, { mode: 'free', score: 0, distance: 7 * 1609.344, top: 40, road: 'I-405 North' }), `jun-1 is a Free Drive job: ${JSON.stringify(jun1)}`);
const dee = (mi) => inbox(profile({ homes: ['orangewood'], distance: mi * 1609.344, story: { done: ['dee-1'], read: ['dee-1'] } }), 1, tue).some((m) => m.id === 'dee-2');
ok(!dee(99) && dee(100), `Dee's demo at 99 mi ${dee(99)}, at 100 mi ${dee(100)}`);
ok(!meets({ kind: 'drive', road: 'I-5 North', miles: 1 }, { mode: 'race', score: 0, distance: 1e5, top: 0, road: 'I-5 North' }), 'a run saved as mode race meets no Free Drive job');

console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
