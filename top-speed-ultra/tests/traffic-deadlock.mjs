// You and a traffic car at rest nose to nose: neither ever moved again, GAS held or not (2026-12-22). The driver must
// give way by itself, GAS alone and REVERSE alone must always free you, the queue behind must not jam, and no car may
// jump. A car ahead at a light and a patrol car must not be shoved about.
// node tests/traffic-deadlock.mjs [game.html] [part of a case's name ...]
import { open, close, start } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
import path from 'node:path';
const [game = 'dist/top-speed-ultra.html', ...only] = process.argv.slice(2);
const must = (ok, why) => { if (!ok) throw new Error(why); };
let page, errors;
const drive = async (at) => {
  if (page) await close();
  ({ page, errors } = await open({ game: path.resolve(game), dpr: 1, settings: { quality: 'low', style: 'retro', density: 'light', time: 'day', start: at } })); await start(page);
  await page.evaluate(() => {
    const g = window.__game; g.autoDrive = false; g.setPaused(true);
    // the one car (and `queue` more behind it, `cop`, `parked`) facing you on a long street, you stopped `gap` m from its bumper
    window.__meet = ({ seed = 0, queue = 0, parked = false, cop = false, gap = 0.3, side = 0, same = false, behind = false, bus = false, junction = false, turn = 0 }) => {
      const L = g.city.traffic, graph = g.city.graph, cars = g.traffic.cars, C = g.traffic.classes[0].len;
      const streets = graph.links.filter((e) => e.path().len > 130 && !e.departure && e !== graph.entry && e.path().lanes > 1 && !/venue|lot/i.test(e.label) && (!bus || L.shuttles.stops.has(e.path())));
      const link = streets[(seed * 37) % streets.length], p = link.path(), s = junction ? p.len - 9 : bus ? L.shuttles.stops.get(p)[0].s - 6 : p.len * 0.55;
      const lane = p.lanes - 1, model = cars.find((c) => !c.cop) ?? window.__model; window.__model = model;
      cars.length = 0;
      const put = (s, extra = {}) => { const d = p.laneCenter(lane), at = p.at(s, d), c = { ...model, cls: 0, path: p, s, ps: s, d, pd: d, v: 0, v0: 12, lane, from: lane, to: lane, t: -1, sig: 0, acc: 0, hitT: 0, stopT: 0, pin: 0, off: false, cop: false, id: 9000 + cars.length, x: at.x, y: at.y, z: at.z, h: at.h, ...extra }; cars.push(c); if (!extra.parked && !extra.cop) L.plan(c, link); return c; };
      const c = put(s, bus ? { cls: 4 } : parked ? { parked, v0: 0 } : cop ? { cop: true } : {});
      if (bus) { L.shuttles.pullIn(c); c.pd = c.d; const at = p.at(c.s, c.d); c.x = at.x; c.z = at.z; }     // (where a shuttle by its stop stands)
      for (let i = 1; i <= queue; i++) put(s - i * 6.4);
      const q = p.at(s + (same ? -1 : 1) * ((bus ? g.traffic.classes[4].len : C) / 2 + g.view().len / 2 + gap), p.laneCenter(lane) + side), P = g.phys;
      g.path = p; P.placeAt(p, p.project(q.x, q.z, s).s, p.laneCenter(lane) + side, 0); if (!same) P.psi = P.ppsi = q.h + Math.PI + turn;
      if (behind) { const b = p.at(s + C + g.view().len + 0.9, p.laneCenter(lane) + side), o = put(s, { parked: true, v0: 0 }); o.parked = true; const w = link.twoWay ? link.path(true) : p, r = w.project(b.x, b.z, w.len / 2), at = w.at(r.s, r.d); Object.assign(o, { path: w, s: r.s, ps: r.s, d: r.d, pd: r.d, x: at.x, z: at.z, y: at.y, h: at.h }); if (link.twoWay) { o.v0 = 12; L.plan(o, link); } }
      L.density = 0; window.__c = c; window.__link = { len: p.len, lanes: p.lanes, two: link.twoWay, label: link.label };
      return window.__link;
    };
    // run it, watching every car: how far each moved in one step, over what its speed allows
    window.__run = (secs, input, stop) => {
      const P = g.phys, c = window.__c, cars = [...g.traffic.cars], x0 = P.x, z0 = P.z, fx = Math.sin(P.psi), fz = Math.cos(P.psi); let jump = 0, t = 0, done = -1;
      const seedAt = g.city?.traffic; if (seedAt) seedAt.seedAt = 1e12;
      for (; t < secs; t += 1 / 30) {
        const was = cars.map((o) => [o.x, o.z]); g.fastForward(1 / 30, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input });
        cars.forEach((o, i) => { if (Math.hypot(P.x - o.x, P.z - o.z) < 60) jump = Math.max(jump, Math.hypot(o.x - was[i][0], o.z - was[i][1]) - Math.max(o.v, 2.2) / 30); });
        const past = (P.x - c.x) * Math.sin(c.h) + (P.z - c.z) * Math.cos(c.h);
        if (done < 0 && ({ past: past < -4, away: Math.hypot(P.x - x0, P.z - z0) > 12, moved: c.v > 3 && past < -4, free: past < -4 || Math.hypot(P.x - c.x, P.z - c.z) > 8 }[stop])) { done = t; if (stop !== 'moved') break; }
      }
      return { done: +done.toFixed(1), jump: +jump.toFixed(3), kept: cars.filter((o) => g.traffic.cars.includes(o)).length + '/' + cars.length, go: +((P.x - x0) * fx + (P.z - z0) * fz).toFixed(1), v: +P.vx.toFixed(1), cars: cars.map((o) => +o.v.toFixed(1)), c: { s: +c.s.toFixed(1), d: +c.d.toFixed(1) } };
    };
  });
};
const N = 8, each = async (o, secs, input, stop, max) => {
  const out = [];
  for (let seed = 0; seed < N; seed++) {
    const r = await page.evaluate(([o, secs, input, stop]) => { const where = window.__meet(o); return { where, ...window.__run(secs, input, stop) }; }, [{ seed, side: [0, 0.5, -0.5, 1.2][seed % 4], ...o }, secs, input, stop]);
    must(r.done >= 0 && r.done <= max, `still stuck after ${secs} s: ${JSON.stringify(r)}`); must(r.jump < 0.06, `a car jumped: ${JSON.stringify(r)}`); out.push(r.done);
  }
  return `${N} streets, free after ${Math.min(...out)} to ${Math.max(...out)} s`;
};
const GAS = { throttle: 1 }, REVERSE = { brake: 1 };
const CASES = {
  'hands off: the driver goes round you': () => each({}, 40, {}, 'past', 30),
  'GAS alone': () => each({}, 20, GAS, 'past', 12),
  'GAS alone, a queue behind the car': () => each({ queue: 3 }, 25, GAS, 'past', 18),
  'GAS alone against a parked car': () => each({ parked: true }, 20, GAS, 'past', 12),
  'half GAS': () => each({}, 25, { throttle: 0.35 }, 'past', 20),
  'REVERSE alone': () => each({}, 12, REVERSE, 'away', 8),
  'REVERSE alone, a car on your back bumper too': () => each({ behind: true }, 25, REVERSE, 'away', 20),
  'the queue behind does not jam': async () => {
    for (let seed = 0; seed < N; seed++) for (const input of [{}, GAS]) {
      const r = await page.evaluate(([seed, input]) => {
        const where = window.__meet({ seed, queue: 3 }), a = window.__run(45, input, 'past'), g = window.__game, cars = [...g.traffic.cars], from = cars.map((c) => [c.x, c.z]);
        g.phys.placeAt(g.path, 5, g.phys.d, 0); const still = window.__run(40, { brake: 0 }, 'never');
        return { where, a, still, went: cars.map((c, i) => Math.round(Math.hypot(c.x - from[i][0], c.z - from[i][1]))), left: cars.map((c) => g.traffic.cars.includes(c)) };
      }, [seed, input]);
      r.input = input; must(r.a.done >= 0 && r.went.every((w, i) => w > 25 || r.still.cars[i] > 3 || !r.left[i]), `jammed: ${JSON.stringify(r)}`); must(r.a.jump < 0.06, `a car jumped: ${JSON.stringify(r)}`);
    }
    return `${N} streets, hands off and with GAS: every car drove on`;
  },
  'a shuttle by its stop': async () => `hands off ${await each({ bus: true }, 45, {}, 'past', 40)}; GAS ${await each({ bus: true }, 25, GAS, 'past', 18)}`,
  'at the mouth of a junction': async () => `hands off ${await each({ junction: true }, 60, {}, 'past', 55)}; GAS ${await each({ junction: true }, 25, GAS, 'past', 18)}`,
  'you stand at an angle: round you without a touch': async () => {
    const n = () => page.evaluate(() => window.__game.collisions), a = await n(), t = [];
    for (const turn of [0.7, -0.7, 1.1, -1.1]) t.push(await each({ turn, gap: 1 }, 45, {}, 'past', 40));
    must(await n() === a, `${await n() - a} collisions`); return t.join('; ');
  },
  'a pushed parked car is drawn where it stands; a queued car you leaned on leaves': async () => {
    const r = await page.evaluate(() => {
      window.__meet({ parked: true }); window.__run(4, { throttle: 1 }, 'never'); const c = window.__c, drawn = Math.hypot(c.s - c.ps, c.d - c.pd);
      window.__meet({ same: true, gap: 0.05 }); const q = window.__c; q.v0 = 0.001; window.__run(3, { throttle: 1 }, 'never'); q.v0 = 12; const s = q.s; window.__run(5, { throttle: 0.3 }, 'never');
      return { drawn, left: +(q.s - s).toFixed(1), v: q.v };
    });
    must(r.drawn < 0.02 && r.left > 12, JSON.stringify(r)); return JSON.stringify(r);
  },
  'a queue ahead of you is not shoved, a patrol car never': async () => {
    const r = await page.evaluate(() => {
      const c0 = (o) => { window.__meet(o); const c = window.__c; if (!o.cop) c.v0 = 0.001; else window.__game.city.traffic.step = () => {}; window.__run(4, { throttle: 1 }, 'never'); return !!c.off; };
      const same = c0({ same: true, gap: 0.05 }), step = window.__game.city.traffic.step, cop = c0({ cop: true }); delete window.__game.city.traffic.step; return { same, cop };
    });
    must(!r.same && !r.cop, `shoved: ${JSON.stringify(r)}`); return JSON.stringify(r);
  },
  'freeway: GAS alone, and REVERSE': async () => {
    // (80 tries each way, always the same 80: the driver's own dice, the lane, the place on the road and how far beside each other you stand. It
    // hung on chance, 6 to 13 s, and eight tries against a limit of 12 failed one run in four on every version, 2026-12-28)
    await drive('I-405 North'); const said = [];
    for (const [name, input, stop] of [['GAS', GAS, 'past'], ['REVERSE', REVERSE, 'away']]) {
      const t = []; let worst = null, jump = null;
      for (let k = 0; k < 80; k++) {
        const r = await page.evaluate(([input, stop, k]) => {
          const g = window.__game, P = g.phys, T = g.traffic, p = window.__road ??= g.path, s0 = window.__from ??= P.s + 40; T.topUp = () => {}; const c = window.__model ??= T.cars.find((o) => Math.abs(T.classes[o.cls].len - 4.88) < 0.01); T.reseed(k + 1); T.cars.length = 0; T.cars.push(c); window.__c = c;     // (reseed empties the road)
          g.path = p;
          const lane = 1 + (k % 2), s = s0 + (k % 16) * 25, d = p.laneCenter(lane), at = p.at(s, d); Object.assign(c, { path: p, s, ps: s, d, pd: d, v: 0, lane, from: lane, to: lane, t: -1, sig: 0, decide: (k * 0.37) % 6, stopT: 0, hitT: 0, pin: 0, pinTo: 0, off: false, x: at.x, y: at.y, z: at.z, h: at.h });
          P.placeAt(p, s + T.classes[c.cls].len / 2 + g.view().len / 2 + 0.3, d + [0, 0.4, -0.4, 0.9][(k >> 1) % 4], 0); P.psi = P.ppsi = at.h + Math.PI;
          const r = window.__run(20, input, stop); delete T.topUp; if (!T.cars.includes(c)) throw new Error('the car is gone'); return { k, ...r };
        }, [input, stop, k]);
        t.push(r.done < 0 ? 99 : r.done); if (!worst || t.at(-1) >= Math.max(...t)) worst = r; if (!jump || r.jump > jump.jump) jump = r;
      }
      const by = [...t].sort((a, b) => a - b), mid = (by[39] + by[40]) / 2, line = `${name}: 80 tries, half of them within ${mid.toFixed(1)} s, mean ${(t.reduce((a, b) => a + b) / 80).toFixed(1)}, worst ${by[79]}`;
      must(mid < 5 && by[79] < 8, `too long nose to nose (half within 5 s, all within 8). ${line}: ${JSON.stringify(worst)}`); must(jump.jump < 0.06, `a car jumped: ${JSON.stringify(jump)}`); said.push(line);
    }
    return said.join('; ');
  },
  // (the car gave way to the side you steered to, and you went along with it, 12 s and more; or the bumpers tapped and it never counted
  // as held, 2026-12-28)
  'freeway: GAS with the wheel held a little turned': async () => {
    await drive('I-405 North'); const said = [];
    for (const wheel of [0.15, -0.15, 0.3, -0.3, 0.5, -0.5]) {
      const t = [];
      for (let k = 0; k < 14; k++) {
        const r = await page.evaluate(([steer, k]) => {
          const g = window.__game, P = g.phys, T = g.traffic, p = window.__road ??= g.path, s0 = window.__from ??= P.s + 40; T.topUp = () => {}; const c = window.__model ??= T.cars.find((o) => Math.abs(T.classes[o.cls].len - 4.88) < 0.01); T.reseed(k + 1); T.cars.length = 0; T.cars.push(c); window.__c = c;
          g.path = p; const lane = 1 + (k >> 1) % 2, s = s0 + k * 25, d = p.laneCenter(lane), at = p.at(s, d); Object.assign(c, { path: p, s, ps: s, d, pd: d, v: 0, lane, from: lane, to: lane, t: -1, sig: 0, decide: (k * 0.37) % 6, stopT: 0, hitT: 0, pin: 0, pinTo: 0, off: false, x: at.x, y: at.y, z: at.z, h: at.h });
          P.placeAt(p, s + T.classes[c.cls].len / 2 + g.view().len / 2 + 0.3, d + [0, 0.2, -0.2, 0.4, -0.4, 0.9, -0.9][k % 7], 0); P.psi = P.ppsi = at.h + Math.PI;
          const r = window.__run(20, { throttle: 1, steer }, 'free'); delete T.topUp; if (!T.cars.includes(c)) throw new Error('the car is gone'); return { wheel: steer, k, ...r };
        }, [wheel, k]);
        must(r.done >= 0 && r.done < 6, `too long nose to nose: ${JSON.stringify(r)}`); must(r.jump < 0.06, `a car jumped: ${JSON.stringify(r)}`); t.push(r.done);
      }
      said.push(`${wheel}: at most ${Math.max(...t)} s`);
    }
    // (one that faces your way, in a queue, is still not shoved, nor a patrol car)
    for (const o of [{ same: true }, { cop: true }]) for (const steer of [0.15, -0.3]) {
      const off = await page.evaluate(([o, steer]) => {
        const g = window.__game, P = g.phys, T = g.traffic, p = window.__road, c = window.__c; T.topUp = () => {}; T.cars.length = 0; T.cars.push(c); const s = window.__from + 60, d = p.laneCenter(1), at = p.at(s, d), step = T.step;
        Object.assign(c, { path: p, s, ps: s, d, pd: d, v: 0, lane: 1, from: 1, to: 1, t: -1, stopT: 0, pin: 0, pinTo: 0, off: false, cop: !!o.cop, x: at.x, y: at.y, z: at.z, h: at.h }); T.step = () => {}; g.path = p;
        P.placeAt(p, s + (o.same ? -1 : 1) * (T.classes[c.cls].len / 2 + g.view().len / 2 + 0.05), d, 0); if (!o.same) P.psi = P.ppsi = at.h + Math.PI;
        window.__run(4, { throttle: 1, steer }, 'never'); c.cop = false; delete T.step; if (T.step !== step) T.step = step; delete T.topUp; return !!c.off;
      }, [o, steer]);
      must(!off, `shoved: ${JSON.stringify([o, steer])}`);
    }
    return `14 tries each. ${said.join('; ')}; a queue and a patrol car stay`;
  },
  // (every lane of a wide, a middling and a narrow freeway; 0 to 10 degrees off straight both ways; hands straight, half and fully over; every
  // size of car. A degree or two off, the bumpers tap and it moved in the steps that touch alone; at the edge of the road it had no way out and
  // you slid along with it, some for good, 2026-12-28)
  'freeway: GAS and REVERSE, any lane, angle and wheel': async () => {
    await drive('I-405 North'); const all = [];
    for (const road of ['I-405 North', 'CA-73 North', 'CA-133 South']) {
      all.push(...await page.evaluate((road) => {
        const g = window.__game, P = g.phys, T = g.traffic, p = g.net.mains.find((q) => q.label === road), out = [], c = window.__one ??= T.cars.find((o) => !o.cop && !o.parked); g.path = p;
        const kinds = T.classes.map((q, i) => i).filter((i) => T.classes[i].len > 3), W = [0, 0.5, -0.5, 1, -1], H = [0, 1.7, -1.7, 2.9, -2.9, 5, -5, 10, -10], O = [0, 0.53, -0.53, 0.25, -0.25, 0.9, -0.9], from = p.len * 0.4;
        let touched = false; const near = T.collide.bind(T); T.collide = (...a) => { const n = near(...a); if (n) touched = true; return n; }; T.topUp = () => {};
        const N = p.lanes * 45, one = (k, back) => {
          const lane = k % p.lanes, n = Math.floor(k / p.lanes), wheel = W[n % 5], turn = H[Math.floor(n / 5) % 9], side = O[(n * 3 + lane) % 7]; T.reseed(k + 1); T.cars.length = 0; T.cars.push(c); c.cls = kinds[n % 3 ? 0 : (n / 3 + lane) % kinds.length];
          const cl = T.classes[c.cls], s = from + (k % 40) * 20, d = p.laneCenter(lane), at = p.at(s, d); Object.assign(c, { path: p, s, ps: s, d, pd: d, v: 0, lane, from: lane, to: lane, t: -1, sig: 0, decide: (k * 0.37) % 6, stopT: 0, hitT: 0, pin: 0, pinTo: 0, off: false, x: at.x, y: at.y, z: at.z, h: at.h });
          P.placeAt(p, s + cl.len / 2 + g.view().len / 2 + 0.3, d + side, 0); P.psi = P.ppsi = at.h + Math.PI + turn / 57.3;
          let jump = 0, last = 0, held = -1, away = -1, t = 0; touched = false;
          for (; t < 20 && away < 0; t += 1 / 30) {
            const x = c.x, z = c.z, v = c.v; g.fastForward(1 / 30, { throttle: back ? 0 : 1, brake: back ? 1 : 0, steer: wheel, handbrake: false });
            jump = Math.max(jump, Math.hypot(c.x - x, c.z - z) - Math.max(c.v, v, 2.2) / 30); if (touched) last = t; touched = false;
            const past = (P.x - c.x) * Math.sin(c.h) + (P.z - c.z) * Math.cos(c.h), gap = Math.hypot(P.x - c.x, P.z - c.z);
            if (held < 0 && t - last > 1) held = last;                                          // (a whole second without a touch: it no longer holds you)
            if ((!back && past < -cl.len / 2 - 1.6) || gap > cl.len / 2 + 5.6) away = t;
          }
          if (!T.cars.includes(c)) throw new Error('the car is gone');
          return { road, k, back, lane, wheel, turn, side, car: cl.id, held: +(held >= 0 ? held : away >= 0 ? away : 99).toFixed(1), away: +(away < 0 ? 99 : away).toFixed(1), jump: +jump.toFixed(3) };
        };
        for (let k = 0; k < N; k++) out.push(one(k, false)); for (let k = 0; k < N; k += 4) out.push(one(k, true));
        // where it stuck for good: the lane at the left edge, your nose toward that edge
        for (const wheel of [0, -0.15]) for (const turn of [-10, -5]) for (const side of [0.53, 0.9, -0.9]) for (const i of kinds) { W.fill(wheel); H.fill(turn); O.fill(side); const all = [...kinds]; kinds.fill(i); out.push(one(p.lanes * out.length, false)); all.forEach((q, j) => { kinds[j] = q; }); }
        T.collide = near; delete T.collide; delete T.topUp; return out;
      }, road));
    }
    const top = (l, k) => l.reduce((a, b) => (b[k] > a[k] ? b : a)), mean = (l, k) => l.reduce((n, x) => n + x[k], 0) / l.length, gas = all.filter((x) => !x.back), back = all.filter((x) => x.back), straight = gas.filter((x) => !x.wheel && x.car !== 'semi');     // (a semi is 20 m to drive by once it has let you go: `held` is for those)
    const line = `GAS: ${gas.length} tries, held ${mean(gas, 'held').toFixed(1)} s, at most ${top(gas, 'held').held}; wheel straight, a semi apart: past it in ${mean(straight, 'away').toFixed(1)} s, at most ${top(straight, 'away').away}; REVERSE: ${back.length}, at most ${top(back, 'away').away} s; largest step ${top(all, 'jump').jump} m`;
    must(top(gas, 'held').held < 8, `held too long. ${line}: ${JSON.stringify(top(gas, 'held'))}`); must(top(straight, 'away').away < 8 && mean(straight, 'away') < 3.8, `too slow with the wheel straight. ${line}: ${JSON.stringify(top(straight, 'away'))}`);
    must(top(back, 'away').away < 4, `REVERSE: ${line}`); must(top(all, 'jump').jump < 0.06, `a car jumped. ${line}: ${JSON.stringify(top(all, 'jump'))}`); return line;
  },
};
let bad = 0; const names = Object.keys(CASES).filter((n) => !only.length || only.some((o) => n.includes(o)));
if (names.some((n) => !n.startsWith('freeway'))) await drive('Anaheim: Harbor Blvd');
for (const n of names) { try { console.log(`ok   ${n}: ${await CASES[n]()}`); must(!errors.length, errors.join(' | ')); } catch (e) { bad++; console.log(`FAIL ${n}: ${String(e.message ?? e).slice(0, 900)}`); } }
await close(); console.log(`${names.length - bad} of ${names.length} passed`); process.exit(bad ? 1 : 0);
