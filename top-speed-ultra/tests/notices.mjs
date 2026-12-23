// The pop-up queue without a browser (node --experimental-strip-types tests/notices.mjs; src/ui/notices.ts): one at a
// time, priority then first in, the cap, duplicates, preemption and timing on a mocked clock.
import { NoticeQueue, CAP, HARD_CAP, MIN_MS, PREEMPT_MS, split } from '../src/ui/notices.ts';

let fails = 0, n = 0;
const ok = (c, msg) => { n++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
// a fake clock: timers fire in time order as it advances
const mkClock = () => {
  let t = 0, seq = 0; const timers = new Map();
  return {
    now: () => t,
    set: (fn, ms) => { const h = ++seq; timers.set(h, { at: t + ms, fn }); return h; },
    clear: (h) => { timers.delete(h); },
    run(ms) { const end = t + ms; for (;;) { let k = null, a = Infinity; for (const [h, v] of timers) if (v.at <= end && v.at < a) { a = v.at; k = h; } if (k === null) break; const v = timers.get(k); timers.delete(k); t = Math.max(t, v.at); v.fn(); } t = end; },
  };
};

{
  const c = mkClock(), q = new NoticeQueue(c);
  const seen = []; q.subscribe(() => { if (q.current) seen.push(q.current.text); });
  q.push('Rerouting', 'info'); q.push('Near miss +250', 'good'); q.push('Heat 2 · Keep moving above 75 mph', 'bad'); q.push('Unlocked: Folata · 50 miles driven', 'good', { prio: 'result' }); q.push('Level 4', 'good');
  ok(q.current === null && q.waiting.length === 5, 'a burst in one tick waits to be ordered (nothing shown before the tick ends)');
  c.run(0);
  ok(q.current?.text === 'Heat 2 · Keep moving above 75 mph', `the critical one shows first (${q.current?.text})`);
  let maxShown = 0; const order = [];
  for (let i = 0; i < 400; i++) { c.run(50); maxShown = Math.max(maxShown, q.current ? 1 : 0); if (q.current && order.at(-1) !== q.current.text) order.push(q.current.text); }
  ok(JSON.stringify(q.log.map((l) => l.prio)) === JSON.stringify(['critical', 'result', 'reward', 'reward', 'tip']), `order by priority, then first in: ${q.log.map((l) => l.prio + ':' + l.text).join(' > ')}`);
  ok(q.current === null && q.waiting.length === 0, 'all five shown, one after another, then none');
  const gaps = q.log.slice(1).map((l, i) => l.at - q.log[i].at);
  ok(gaps.every((g) => g >= MIN_MS), `each stays up at least ${MIN_MS} ms while others wait (${gaps.join(', ')} ms)`);
}
{
  const c = mkClock(), q = new NoticeQueue(c);
  for (let i = 0; i < CAP + 3; i++) q.push(`tip ${i}`, 'info');
  q.push('Rolling roadblock in your lane', 'bad');
  c.run(0);
  ok(q.waiting.length <= CAP && q.dropped === 4, `the line holds ${CAP} at most (${q.waiting.length} waiting, ${q.dropped} dropped)`);
  ok(q.current?.text === 'Rolling roadblock in your lane', 'a critical one is never the one dropped');
  ok(q.waiting.map((w) => w.text).join(',') === 'tip 0,tip 1,tip 2,tip 3', `the newest of the lowest priority go first (${q.waiting.map((w) => w.text).join(',')})`);
}
{
  const c = mkClock(), q = new NoticeQueue(c);
  q.push('Rerouting', 'info'); c.run(0);
  const id = q.current.id;
  c.run(800); q.push('Rerouting', 'info'); q.push('Rerouting', 'info');
  ok(q.current.id === id && q.current.count === 3 && q.waiting.length === 0, `a duplicate collapses into the one showing (count ${q.current.count})`);
  q.push('Level 4', 'good'); q.push('Level 4', 'good'); c.run(0);
  ok(q.waiting.length === 1 && q.waiting[0].count === 2, 'and into one waiting');
  c.run(200);
  ok(q.current.text === 'Rerouting', 'the duplicate kept it up past its own 1.6 s');
}
{
  const c = mkClock(), q = new NoticeQueue(c);
  q.push('Hold Pause for the quick menu', 'info'); c.run(0);
  c.run(100); q.push('Too slow: a unit is on you', 'bad'); c.run(0);
  ok(q.current.prio === 'tip', 'a critical one waits for the tip a moment');
  c.run(PREEMPT_MS);
  ok(q.current?.prio === 'critical', `and takes over within ${PREEMPT_MS} ms of the tip appearing`);
  ok(q.dismiss() && q.current?.text === 'Hold Pause for the quick menu', `a dismiss ends it at once, and the tip it cut short comes back (${q.current?.text})`);
  ok(q.dismiss() && q.current === null, 'a dismissed one never comes back');
}
// review 2026-12-21, must-fix 1: the line on screen pushed again and again must not hold back what waits
{
  const c = mkClock(), q = new NoticeQueue(c);
  q.push('Rerouting', 'info'); c.run(0);
  c.run(300); q.push('Heat 3 · Keep moving above 100 mph', 'bad'); c.run(0);
  let shownAt = -1;
  for (let t = 0; t < 20000 && shownAt < 0; t += 50) { if (t % 500 === 0) q.push('Rerouting', 'info'); c.run(50); if (q.current?.prio === 'critical') shownAt = t; }
  ok(shownAt >= 0 && shownAt <= PREEMPT_MS + 100, `an alert waiting behind "Rerouting" pushed every 500 ms shows within ${PREEMPT_MS} ms (${shownAt} ms)`);
}
{
  const c = mkClock(), q = new NoticeQueue(c);
  q.push('Too slow: a unit is on you', 'bad'); c.run(0);
  c.run(200); q.push('Unlocked: Tempesta · 150 miles driven', 'good', { prio: 'result' }); c.run(0);
  let shownAt = -1;
  for (let t = 0; t < 20000 && shownAt < 0; t += 50) { if (t % 1000 === 0) q.push('Too slow: a unit is on you', 'bad'); c.run(50); if (q.current?.prio === 'result') shownAt = t; }
  ok(shownAt >= 0 && shownAt <= 2400, `an unlock waiting behind an alert repeated every second shows once the alert's busy time is up, not later than an alert's own 2.4 s (${shownAt} ms)`);
}
{
  const c = mkClock(), q = new NoticeQueue(c);
  for (let i = 0; i < 12; i++) q.push(`Near miss +${100 + 0 * i}`, 'good');    // the same points every time: collapses
  q.push('Heat 2 · Keep moving above 75 mph', 'bad'); c.run(0);
  ok(q.current?.prio === 'critical', 'a heat-up after a run of identical near misses shows first');
}
// should-fix 3: one cut short goes back and shows again in full, once
{
  const c = mkClock(), q = new NoticeQueue(c);
  const price = "Vega & Vinnie's is members only: 2,500 cash for a lifetime entry. Join from the Get out panel";
  q.push(price, 'info'); c.run(0);
  c.run(100); q.push('One clean mile', 'good'); c.run(0);
  for (let i = 0; i < 200; i++) c.run(50);
  const shows = q.log.filter((l) => l.text === price);
  ok(shows.length === 2, `a long tip cut short for a reward comes back after it (${q.log.map((l) => l.text.slice(0, 18)).join(' > ')})`);
  const second = shows[1], after = q.log[q.log.indexOf(second) + 1];
  ok(!after || after.at - second.at >= MIN_MS, 'and gets its full time the second time');
  // a second reward can't cut it again: it gets its busy time
  const c2 = mkClock(), q2 = new NoticeQueue(c2);
  q2.push('Rerouting', 'info'); c2.run(0);
  c2.run(100); q2.push('Near miss +300', 'good'); c2.run(0);
  let back = -1, end = -1;
  for (let t = 0; t < 8000; t += 50) {
    c2.run(50);
    if (back < 0 && q2.current?.text === 'Rerouting' && q2.log.filter((l) => l.text === 'Rerouting').length === 2) { back = t; q2.push('Near miss +400', 'good'); }
    if (back >= 0 && end < 0 && q2.current?.text !== 'Rerouting') end = t;
  }
  ok(back >= 0 && end - back >= MIN_MS, `cut short at most once: back on screen, it stays ${end - back} ms with a reward waiting (at least ${MIN_MS})`);
}
// should-fix 4: the cap keeps alerts and results; a stale alert of the same kind goes first
{
  const c = mkClock(), q = new NoticeQueue(c);
  q.push('Rolling roadblock in your lane', 'bad'); c.run(0);          // on screen
  const alerts = ['Heat 2 · Keep moving above 75 mph', 'Too slow: a unit is on you', 'Roadblock ahead', 'Spike strip ahead', 'Heat 3 · Keep moving above 100 mph'];
  for (const a of alerts) q.push(a, 'bad');
  q.push('Unlocked: Tempesta · 150 miles driven', 'good', { prio: 'result' }); c.run(0);
  ok(q.waiting.some((w) => w.text.startsWith('Unlocked')), `an unlock is never what the cap drops (${q.waiting.map((w) => w.text.slice(0, 12)).join(', ')})`);
  ok(!q.waiting.some((w) => w.text.startsWith('Heat 2')) && q.waiting.some((w) => w.text.startsWith('Heat 3')) && q.waiting.length === CAP, `the stale "Heat 2" went for it (${q.dropped} dropped)`);
  for (let i = 0; i < HARD_CAP + 4; i++) q.push(`Alert${i} · of its own kind`, 'bad');
  ok(q.waiting.length === HARD_CAP && q.waiting.some((w) => w.text.startsWith('Unlocked')), `past ${HARD_CAP} the oldest alerts go, the unlock stays (${q.waiting.length} waiting)`);
}
// a store sheet holds everything; leaving a drive clears its alerts and tips but keeps what it earned
{
  const c = mkClock(), q = new NoticeQueue(c);
  q.push('Copied', 'good', { prio: 'result' }); c.run(0);
  q.hold(true); c.run(0);
  ok(q.current === null && q.waiting.length === 1, 'held: nothing on screen, the one showing waits');
  q.push('Level 4', 'good'); c.run(5000);
  ok(q.current === null && q.waiting.length === 2, 'and nothing shows or times out while held');
  q.hold(false); c.run(0);
  ok(q.current?.text === 'Copied', `released: it shows again (${q.current?.text})`);
  q.push('Too slow: a unit is on you', 'bad'); q.push('Rerouting', 'info'); c.run(0);
  q.clear((n) => n.prio === 'result' || n.prio === 'reward'); c.run(0);
  ok([q.current, ...q.waiting].every((n) => n && n.prio !== 'critical' && n.prio !== 'tip') && q.waiting.some((n) => n.text === 'Level 4'), `leaving a drive: ${[q.current, ...q.waiting].map((n) => n?.text).join(', ')}`);
}
ok(split('Heat 2 · Keep moving above 75 mph').join('|') === 'Heat 2|Keep moving above 75 mph' && split('Level 4').join('|') === 'Level 4|', 'a line splits into title and detail at its first " · "');
{
  // in a drive (quiet): rewards and tips are rationed, alerts and results are not (owner, 2026-12-21)
  const c = mkClock(), q = new NoticeQueue(c); q.quiet = true;
  q.push('Rerouting', 'info'); q.push('Near miss +250', 'good'); q.push('Under 50 mph', 'bad'); q.push('Unlocked: Folata', 'good', { prio: 'result' }); q.push('Level 4', 'good');
  c.run(30000);
  ok(JSON.stringify(q.log.map((l) => l.prio)) === JSON.stringify(['critical', 'result', 'reward']) && q.dropped === 2, `a burst in a drive: ${q.log.map((l) => l.prio).join(' > ')}, ${q.dropped} dropped`);
  const before = q.log.length;
  q.push('Near miss +100', 'good'); c.run(100); q.push('Heat 2', 'bad'); c.run(5000);
  ok(q.log.length === before + 2, 'past the gap a reward shows again, and an alert always shows');
  q.push('Near miss +50', 'good'); c.run(3000);
  ok(q.log.length === before + 2, 'a reward inside the gap is dropped');
}
console.log(`${n - fails} of ${n} passed`);
process.exit(fails ? 1 : 0);
