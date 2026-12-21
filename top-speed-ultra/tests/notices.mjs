// The pop-up queue without a browser (node --experimental-strip-types tests/notices.mjs; src/ui/notices.ts): one at a
// time, priority then first in, the cap, duplicates, preemption and timing on a mocked clock.
import { NoticeQueue, CAP, MIN_MS, PREEMPT_MS, split } from '../src/ui/notices.ts';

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
  ok(q.dismiss() && q.current === null, 'a dismiss ends it at once');
}
ok(split('Heat 2 · Keep moving above 75 mph').join('|') === 'Heat 2|Keep moving above 75 mph' && split('Level 4').join('|') === 'Level 4|', 'a line splits into title and detail at its first " · "');
console.log(`${n - fails} of ${n} passed`);
process.exit(fails ? 1 : 0);
