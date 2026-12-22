// node tests/cops-robbers-spots.mjs [dist/top-speed-ultra.html] [--spots=30] [--seed=1]
// Cops & Robbers from many places in the arena, in the built game with its real street traffic: wherever a round starts,
// the computer's car is on the street at once; a player who sits still with the bag is soon in the Cop's reach, both
// when the round opens that way and when the bag has just come from the car ahead; the Cop also gets onto the street by
// Diamond Boulevard's entrance whatever is queueing there. No picture is drawn: the simulation alone.
import path from 'node:path';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
const flag = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const game = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html');
const { page, errors } = await open({ game, dpr: 1, settings: { quality: 'low', style: 'standard' } });
let bad = 0; const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'BAD '} ${text}`); };
try {
  await page.evaluate(async () => { await window.__game.start('free', 'Anaheim: Platinum Triangle', null, { explicitStart: true }); });
  await page.waitForFunction(() => !document.querySelector('.loading-screen,.loadbar') && window.__game.inAnaheim, null, { timeout: 900000 });
  const R = await page.evaluate(([n, seed]) => {
    const g = window.__game; g.hold(true); let r = seed * 7919; const rand = () => ((r = (Math.imul(1664525, r) + 1013904223) >>> 0) / 4294967296);
    const still = { throttle: 0, brake: 1, steer: 0 }, links = g.city.graph.links, out = [];
    localStorage.setItem('oc.tag.taught.v1', '1');
    const near = (secs) => { let first = null, min = 999; const h0 = g.tag.onMe; for (let t = 0; t < secs && first === null; t += 0.5) { g.fastForward(0.5, still); const u = g.tag?.bot.unit; if (u) min = Math.min(min, Math.hypot(u.x - g.phys.x, u.z - g.phys.z)); if (g.tag.onMe > h0) first = t + 0.5; } return { first, min: Math.round(min), why: { ...g.tag.bot.why } }; };
    for (let i = 0; i < n; i++) {
      let p, l; do { l = links[Math.floor(rand() * links.length)]; p = l.path(l.twoWay && rand() > 0.5); } while (l.departure || /Diamond|Lot|lot|Venue/.test(l.label ?? '') || p.len < 60 || Math.hypot(p.at(p.len / 2, 0).x + 5480, p.at(p.len / 2, 0).z + 8780) > 420);
      g.endTag(); g.placeCar(p, p.len * (0.25 + 0.5 * rand()), 0, 0); g.fastForward(4, still);
      g.tagFirst = 1; const a = { label: l.label, ok: g.startTag() }; a.unit = !!g.tag?.bot.unit; const u = g.tag?.bot.unit; a.d = u ? Math.round(Math.hypot(u.x - g.phys.x, u.z - g.phys.z)) : null;
      g.fastForward(2, still); g.forceTag(); a.handed = near(25);
      g.endTag(); g.fastForward(3, still); g.tagFirst = 0; g.startTag(); a.unit0 = !!g.tag?.bot.unit; a.opened = near(25);
      out.push(a);
    }
    g.endTag();
    const start = g.city.graph.locate(-5480, -8780, Math.PI); g.placeCar(start.path, start.s, 0, 0); let door = 0; const doors = 12;
    for (let i = 0; i < doors; i++) { g.fastForward(6, still); g.tagFirst = 1; g.startTag(); const d = g.lotDoorFor(); if (d && g.tag.bot.enterAt(d.path, d.s)) door++; g.endTag(); }
    // a wide street's two sides are two links that share no junction: the other side, 12 to 38 m off, is in reach
    const wide = { pairs: 0, clear: 0 };
    for (const a of links) for (const b of links) if (a !== b && a.label && a.label === b.label && ![a.from, a.to].some((n) => n === b.from || n === b.to)) {
      const p = a.path(), q = b.path(), u = p.at(p.len / 2, 0), v = q.at(q.len / 2, 0), d = Math.hypot(u.x - v.x, u.z - v.z); if (d < 12 || d > 38 || /Diamond|Lot|Venue/.test(a.label)) continue;
      g.placeCar(p, p.len / 2, 0, 0); wide.pairs++; if (g.tagClear(q)) wide.clear++;
    }
    return { out, door, doors, wide };
  }, [Number(flag('spots', 30)), Number(flag('seed', 1))]);
  const N = R.out.length, mid = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
  for (const a of R.out) if (!a.unit || !a.unit0 || a.handed.first === null || a.opened.first === null) console.log('     ', JSON.stringify(a));
  const both = R.out.filter((a) => a.unit && a.unit0).length, h = R.out.filter((a) => a.handed.first !== null), o = R.out.filter((a) => a.opened.first !== null);
  console.log(`      first splash on a player who sits still: after a swap ${mid(h.map((a) => a.handed.first))} s, from the start ${mid(o.map((a) => a.opened.first))} s (middle case)`);
  check(R.wide.pairs > 0 && R.wide.clear === R.wide.pairs, `across a wide street's median the other car is in reach: ${R.wide.clear} of ${R.wide.pairs} pairs of roadways`);
  check(both === N, `the computer's car is on the street at once, both sides, from ${both} of ${N} places`);
  check(h.length >= N * 0.9, `after a swap the Cop reaches a still player within 25 s from ${h.length} of ${N}`);
  check(o.length >= N * 0.9, `at a round's start the Cop reaches a still player within 25 s from ${o.length} of ${N}`);
  check(R.door === R.doors, `the lot entrance takes the Cop's car ${R.door} of ${R.doors} times`);
  check(!errors.length, `no page errors ${errors[0] ?? ''}`);
} catch (e) { bad++; console.log('BAD  threw', e.stack ?? e); } finally { await close(); }
console.log(bad ? `FAIL ${bad}` : 'PASS'); process.exit(bad ? 1 : 0);
