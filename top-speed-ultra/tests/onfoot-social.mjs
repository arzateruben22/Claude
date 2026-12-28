// node --test tests/onfoot-social.mjs — the on-foot social pieces (owner, 2026-12-16; owner-refs/DECISIONS.md): talking
// groups notice you (Greeter), the party guest (PartyGuest), and the Mood pill gone from the screen. Runs the same
// engine both venue builds run (src/onfoot/engine/onfoot-social.ts) against a fake room, seeded, at 30 Hz.
import { build } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const {outputFiles} = await build({stdin: { contents: `export * from './src/onfoot/engine/onfoot-social';`, loader:'ts', resolveDir:process.cwd() }, write:false, format:'esm', bundle:true });
const S = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const {Greeter, PartyGuest, GREET, PARTY} = S;
const seeded = (seed) => () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const DEG = Math.PI / 180;

// ------------------------------------------------------------------------------------------------ the greeting
/** a pair talking face to face (A and B, 1 m apart) and a second pair off to the right; you at the origin */
function greetRoom(seed = 1, o = {}) {
  const player = {x: 0, z: 0};
  const person = (id, name, x, z) => ({id, name, x, z, heading: 0, att: null});
  const pair = (id, a, b) => { a.heading = Math.atan2(b.x - a.x, b.z - a.z); b.heading = Math.atan2(a.x - b.x, a.z - b.z); return {id, members: [a, b]}; };
  const A = person(1, 'Dee', -0.5, 3), B = person(2, 'Bo', 0.5, 3), C = person(3, 'Cy', 3, 0.6), D = person(4, 'Di', 3, -0.4);
  const groups = [pair(10, A, B), pair(20, C, D)];
  const facesEach = (g) => { const [a, b] = g.members; return Math.abs(wrap(Math.atan2(b.x - a.x, b.z - a.z) - a.heading)) < 1e-6 && Math.abs(wrap(Math.atan2(a.x - b.x, a.z - b.z) - b.heading)) < 1e-6; };
  const st = {yaw: 0, free: true, quiet: true, hour: 21, t: 0, said: [], you: [], chips: [], hush: [], attends: []};
  const room = {
    player, venue: o.venue ?? 'bar',
    facing: () => st.yaw,
    groups: () => groups.map((g) => ({id: g.id, members: g.members, cx: (g.members[0].x + g.members[1].x) / 2, cz: (g.members[0].z + g.members[1].z) / 2})),
    free: () => st.free, quiet: () => st.quiet, sees: () => true, hour: () => st.hour,
    say: (n, text, s, toYou) => st.said.push({t: st.t, id: n.id, text, toYou}),
    you: (text) => st.you.push({t: st.t, text}),
    chips: (p) => st.chips.push({t: st.t, p}),
    // (the fake body: attention turns them to you, back again faces their partner)
    attend: (n, to) => {
      n.att = to; st.attends.push({t: st.t, id: n.id, to});
      if (to === 'you') n.heading = Math.atan2(player.x - n.x, player.z - n.z);
      if (to === null) { const g = groups.find((k) => k.members.includes(n)), m = g.members.find((k) => k !== n); n.heading = Math.atan2(m.x - n.x, m.z - n.z); }
    },
    hush: (id, on) => st.hush.push({t: st.t, id, on}),
  };
  const g = new Greeter(room, seeded(seed));
  const tick = (s) => { for (let i = 0; i < Math.round(s * 30); i++) { st.t += 1 / 30; g.tick(1 / 30); } };
  const lookAt = (x, z) => { st.yaw = Math.atan2(x - player.x, z - player.z); };
  return {g, st, room, tick, lookAt, groups, A, B, C, D, player, facesEach};
}

test('greeting: looking at a talking pair in range for about 1.2 s starts exactly one greeting', () => {
  const r = greetRoom(3);
  r.lookAt(0, 3);
  r.tick(1.0); assert.equal(r.g.count, 0, 'not before the hold');
  r.tick(0.5); assert.equal(r.g.count, 1, 'one greeting after ~1.2 s');
  const hello = r.st.said[0];
  assert(hello.toYou && [r.A.id, r.B.id].includes(hello.id), 'said to you by one of the pair');
  assert(S.HELLO.concat(S.HELLO_EVENING, S.HELLO_BAR).includes(hello.text), 'from the pool: ' + hello.text);
  assert.deepEqual(r.st.chips[0].p.length, 2, 'two reply chips');
  // the greeter turns to you; the partner glances (head only)
  const by = hello.id === r.A.id ? r.A : r.B, partner = by === r.A ? r.B : r.A;
  assert.equal(by.att, 'you'); assert.equal(partner.att, 'glance');
  assert.deepEqual(r.st.hush.at(-1), {t: r.st.hush.at(-1).t, id: 10, on: true});
  // still looking, for a whole minute: the same pair never greets twice
  r.tick(60); assert.equal(r.g.count, 1);
  assert.equal(r.st.said.filter((s) => S.HELLO.concat(S.HELLO_EVENING, S.HELLO_BAR, S.HELLO_LATE, S.HELLO_DAY, S.HELLO_LOT).includes(s.text)).length, 1);
});

test('greeting: the member facing you most greets (the nearest of those about level)', () => {
  const r = greetRoom(5);
  // B turned toward you (a little), A still faces B
  r.B.heading = Math.atan2(r.player.x - r.B.x, r.player.z - r.B.z) + 30 * DEG;
  r.lookAt(0, 3); r.tick(1.5);
  assert.equal(r.st.said[0].id, r.B.id);
});

test('greeting: looking away, out of range, too briefly, or while something else is said starts none', () => {
  // 30 degrees off the pair
  let r = greetRoom(); r.st.yaw = 30 * DEG; r.tick(10); assert.equal(r.g.count, 0, 'outside the 20 degree cone');
  // in the cone (15 degrees off) it does
  r = greetRoom(); r.st.yaw = Math.atan2(0, 3) + 15 * DEG; r.tick(1.5); assert.equal(r.g.count, 1, 'inside the cone');
  // out of range: the pair 6 m off
  r = greetRoom(); r.A.z = 6; r.B.z = 6; r.lookAt(0, 6); r.tick(10); assert.equal(r.g.count, 0, 'beyond 4.5 m');
  // a glance of a second, away, a second again: the hold starts over
  r = greetRoom(); for (let k = 0; k < 6; k++) { r.lookAt(0, 3); r.tick(1.0); r.st.yaw = Math.PI; r.tick(0.4); } assert.equal(r.g.count, 0, 'a held look, not glances');
  // another line on screen (a caption, chips, a visit) or you're busy (a menu, a seat): none
  r = greetRoom(); r.st.quiet = false; r.lookAt(0, 3); r.tick(10); assert.equal(r.g.count, 0, 'not over another line');
  r.st.quiet = true; r.st.free = false; r.tick(10); assert.equal(r.g.count, 0, 'not while busy');
  r.st.free = true; r.tick(1.5); assert.equal(r.g.count, 1, 'then it can');
});

test('greeting: no reply, and they face each other again within a few seconds (heads, bodies, their talk)', () => {
  const r = greetRoom(7);
  r.lookAt(0, 3); r.tick(1.5);
  const t0 = r.st.said[0].t;
  assert(!r.facesEach(r.groups[0]), 'turned to you');
  let back = null;
  for (let i = 0; i < 30 * 8 && back === null; i++) { r.tick(1 / 30); if (r.A.att === null && r.B.att === null) back = r.st.t; }
  assert(back !== null && back - t0 <= GREET.wait + 0.1, `back after ${back && (back - t0).toFixed(2)} s`);
  assert(r.facesEach(r.groups[0]), 'facing each other again');
  assert.equal(r.st.hush.at(-1).on, false, 'their own talk picks up');
  assert.equal(r.st.chips.at(-1).p, null, 'the chips go');
  assert.equal(r.g.timeouts, 1);
  // (a soft "Anyway..." not said to you, sometimes)
  for (const s of r.st.said.slice(1)) if (S.GREET_BACK.includes(s.text)) assert.equal(s.toYou, false);
});

test('greeting: looking or walking away ends it early', () => {
  let r = greetRoom(); r.lookAt(0, 3); r.tick(1.5); assert(r.g.active);
  r.st.yaw = Math.PI / 2; r.tick(0.3); assert(!r.g.active, 'looked away'); assert.equal(r.A.att, null);
  r = greetRoom(); r.lookAt(0, 3); r.tick(1.5); assert(r.g.active);
  r.player.z = -5; r.tick(0.3); assert(!r.g.active, 'walked away');
});

test('greeting: a reply chip gets one friendly follow-up, then they turn back to each other', () => {
  const r = greetRoom(11);
  r.lookAt(0, 3); r.tick(1.5);
  const pair = r.g['g'].replies;
  assert(r.g.offering);
  assert(r.g.reply(1)); assert(!r.g.reply(1), 'once');
  assert.equal(r.st.you.at(-1).text, pair.chips[1]);
  assert.equal(r.st.chips.at(-1).p, null);
  r.tick(1.2);
  assert.equal(r.st.said.at(-1).text, pair.answers[1], 'the follow-up');
  r.tick(2.5);
  assert(!r.g.active && r.A.att === null && r.B.att === null && r.facesEach(r.groups[0]));
  assert.equal(r.g.replies, 1);
  // a typed reply works the same way (the chat button)
  const q = greetRoom(12); q.lookAt(0, 3); q.tick(1.5);
  assert(q.g.respond('hey, love this place', 'Right? Best spot in town.'));
  q.tick(1.2); assert.equal(q.st.said.at(-1).text, 'Right? Best spot in town.');
});

test('greeting: cooldowns (20 s between any two; the same people not for 2 to 3 minutes)', () => {
  const r = greetRoom(13);
  r.lookAt(0, 3); r.tick(1.5); assert.equal(r.g.count, 1);
  r.tick(5); assert(!r.g.active);
  const end = r.st.t;
  // the other pair, straight away: not inside 20 s
  r.lookAt(3, 0.1);
  r.tick(20 - (r.st.t - end) - 0.5); assert.equal(r.g.count, 1, 'the 20 s gap');
  r.tick(2.0); assert.equal(r.g.count, 2, 'then the other pair greets');
  r.tick(6);
  // back to the first pair: not inside two minutes of its greeting
  r.lookAt(0, 3);
  r.tick(80); assert.equal(r.g.count, 2, 'the same pair stays quiet for 2 minutes');
  r.tick(100); assert.equal(r.g.count, 3, 'and greets again after 2 to 3');
});

test('greeting: lines vary, the partner sometimes says "Hey.", late-night and venue lines come up', () => {
  const lines = new Set(); let hey = 0, late = 0, lot = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = greetRoom(seed, {venue: seed % 2 ? 'bar' : 'lot'}); r.st.hour = seed % 3 ? 21 : 1;
    // (the partner's "Hey." comes 3 s into the hello: the hello's 1.2 s hold, then 3 s)
    r.lookAt(0, 3); r.tick(4.6);
    lines.add(r.st.said[0].text);
    if (r.st.said.some((s) => s.text === 'Hey.' && s.id !== r.st.said[0].id)) hey++;
    if (S.HELLO_LATE.includes(r.st.said[0].text)) late++;
    if (S.HELLO_LOT.includes(r.st.said[0].text)) lot++;
  }
  assert(lines.size >= 6, `${lines.size} different greetings`);
  assert(hey >= 8 && hey <= 32, `"Hey." from the partner in ${hey} of 40`);
  assert(late >= 1 && lot >= 1, `late ${late}, lot ${lot}`);
});

// ------------------------------------------------------------------------------------------------ the party guest
/** five talking groups round a 30 m square, a guest on his own, you near the middle; straight walks */
function partyRoom(seed = 1, o = {}) {
  const player = {x: 0, z: 0};
  const people = [];
  const mk = (id, x, z) => { const p = {id, name: 'P' + id, x, z, heading: 0, att: null, clips: []}; people.push(p); return p; };
  const centres = [[-8, -8], [8, -8], [8, 8], [-8, 8], [0, 12]];
  const groups = centres.map(([cx, cz], i) => ({id: 100 + i, home: {cx, cz}, members: [mk(i * 10 + 1, cx - 0.6, cz), mk(i * 10 + 2, cx + 0.6, cz), mk(i * 10 + 3, cx, cz + 0.7)]}));
  const loner = mk(99, -12, 2);
  const st = {free: true, quiet: true, typing: false, reduced: !!o.reduced, t: 0, said: [], reacts: [], chips: [], you: [], hush: [], moves: [], recruited: null, released: 0, minYou: Infinity, minCrash: Infinity};
  const room = {
    player, venue: 'lot',
    lively: () => true,
    recruit: () => { const g = groups[0], m = g.members.pop(); st.recruited = {m, home: {x: m.x, z: m.z, heading: m.heading}}; return m; },
    alive: () => true,
    home: () => st.recruited.home,
    release: (n) => { st.released++; groups[0].members.push(n); },
    groups: () => [...groups.filter((g) => g.members.length && !g.members.includes(st.recruited?.m)).map((g) => ({id: g.id, members: g.members, cx: g.home.cx, cz: g.home.cz})), {id: 999, members: [loner], cx: loner.x, cz: loner.z}],
    route: (ax, az, bx, bz) => [{x: ax, z: az}, {x: bx, z: bz}],
    walkable: () => true,
    // (everyone on the floor: the groups, the stranger, a bystander a test adds; never him)
    bodyNear: (x, z, r, not) => { let b = null, bd = r; for (const m of people) { if (m === not) continue; const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; b = m; } } return b && {x: b.x, z: b.z}; },
    free: () => st.free, quiet: () => st.quiet, typing: () => st.typing, reduced: () => st.reduced,
    move: (n, how) => st.moves.push(how),
    look: () => {},
    say: (n, text, s, toYou) => st.said.push({t: st.t, id: n.id, text, toYou}),
    react: (m, kind) => { st.reacts.push({t: st.t, id: m.id, kind}); m.att = kind === null ? null : 'party'; if (kind === 'groan' || kind === 'shake') m.clips.push(kind); },
    you: (text) => st.you.push({t: st.t, text}),
    chips: (p) => st.chips.push({t: st.t, p}),
    hush: (id, on) => st.hush.push({t: st.t, id, on}),
  };
  const p = new PartyGuest(room, seeded(seed));
  st.minAny = Infinity;
  const tick = (s, each) => { for (let i = 0; i < Math.round(s * 30); i++) { st.t += 1 / 30; each?.(st.t); p.tick(1 / 30); const g = p.guest; if (g) st.minYou = Math.min(st.minYou, Math.hypot(g.x - player.x, g.z - player.z));
    // (once he's off: anyone on the floor, the whole time; at a crash, anyone at all)
    if (g && p.phase !== 'off') for (const m of people) if (m !== g && !(p.phase === 'home' && m === g)) { const d = Math.hypot(g.x - m.x, g.z - m.z); if (p.phase === 'crash') st.minCrash = Math.min(st.minCrash, d); if (p.phase !== 'home' || d > 0) st.minAny = Math.min(st.minAny, d); } } };
  return {p, st, room, tick, groups, loner, player, people, mk};
}

test('party guest: dances group to group, crashes their talk, and they react (groans, eye-rolls, then back to talking)', () => {
  const r = partyRoom(21);
  r.tick(300);
  const groupsCrashed = new Set(r.p.crashes.map((c) => c.group));
  assert(r.p.visits >= 6, `${r.p.visits} crashes in 5 minutes`);
  assert(groupsCrashed.size >= 4, `${groupsCrashed.size} different groups (and the stranger on their own): ${[...groupsCrashed]}`);
  // the reactions: a groan line from one of the group, and head shakes from the others
  const groans = r.st.reacts.filter((x) => x.kind === 'groan'), shakes = r.st.reacts.filter((x) => x.kind === 'shake');
  assert(groans.length >= r.p.visits - 1 && shakes.length >= groans.length, `groans ${groans.length}, shakes ${shakes.length}`);
  assert(r.st.said.filter((s) => S.PARTY_GROANS.includes(s.text)).length >= r.p.visits - 1, 'their lines ("Not again...")');
  assert(r.st.said.some((s) => S.PARTY_GROUP.includes(s.text)) && r.st.said.some((s) => S.PARTY_BYE.includes(s.text)), 'his own loud lines');
  // every crash pauses the group's talk and lets it go again; everyone's attention goes back to their group
  const open = new Map(); for (const h of r.st.hush) open.set(h.id, h.on);
  assert([...open.values()].every((on) => on === false) || r.p.phase === 'crash', 'every hush lifted');
  for (const g of r.groups) for (const m of g.members) if (r.p.crashing !== g.id) assert.equal(m.att, null, `${m.name} back with their group`);
  // the dance: walk with the dance's arms, dance in place; spins
  assert(r.st.moves.includes('walk') && r.st.moves.includes('dance'));
  assert(r.p.spins >= 8, `${r.p.spins} spins`);
  // PG: he stands well clear (1.4 m) of everyone while he crashes a talk, the group's people and anyone else (his fist
  // pumps never reach anyone), and never walks through anyone on the way
  assert(r.st.minCrash >= PARTY.room - 0.05, `stood ${r.st.minCrash.toFixed(2)} m from someone while crashing`);
  assert(r.st.minAny >= 0.5, `passed within ${r.st.minAny.toFixed(2)} m of someone`);
});

test('party guest: comes over to you now and then (not before 40 s, at most about once a minute), stops short, leaves if ignored', () => {
  const r = partyRoom(22);
  r.tick(360);
  const a = r.p.approaches;
  assert(a.length >= 3, `${a.length} approaches in 6 minutes: ${a}`);
  assert(a[0] >= PARTY.youFirst, `first at ${a[0]} s`);
  for (let i = 1; i < a.length; i++) assert(a[i] - a[i - 1] >= 60, `approaches ${a[i - 1]} and ${a[i]} under a minute apart`);
  // he stops short of you and never ends up on top of you
  assert(r.st.minYou >= 0.7, `came within ${r.st.minYou.toFixed(2)} m`);
  assert(r.p.report().log.length > 0);
  // his chips, and with no reply: a goodbye line to you, the chips go, he dances off
  assert(r.st.chips.some((c) => c.p && c.p[0] === 'Nice moves!'));
  assert(r.p.ignored >= a.length - 1 && r.p.ignored <= a.length, `ignored ${r.p.ignored} of ${a.length}`);
  assert(r.st.said.some((s) => s.toYou && S.PARTY_IGNORED.includes(s.text)));
  assert(r.st.said.filter((s) => s.toYou).every((s) => [...S.PARTY_YOU, ...S.PARTY_IGNORED, ...S.PARTY_ANSWERS].includes(s.text)));
});

test('party guest: a reply gets his answer; typing holds his wait; busy or a line on screen keeps him off', () => {
  const r = partyRoom(23);
  r.tick(PARTY.youFirst + 1);
  let k = 0; while (r.p.phase !== 'you' && k++ < 30 * 60) r.tick(1 / 30);
  assert.equal(r.p.phase, 'you');
  assert(r.p.offering);
  r.st.typing = true; r.tick(8); assert(r.p.offering, 'waits while you type'); r.st.typing = false;
  assert(r.p.reply(0)); assert.equal(r.st.you.at(-1).text, 'Nice moves!');
  r.tick(1.2); assert.equal(r.st.said.at(-1).text, S.PARTY_ANSWERS[0]);
  r.tick(3); assert.notEqual(r.p.phase, 'you');
  // never with something else on: no approach while not quiet
  const q = partyRoom(24); q.st.quiet = false; q.tick(240); assert.equal(q.p.youVisits, 0, 'no approach over another line');
});

test('party guest: steps round you, never in your way', () => {
  const r = partyRoom(25);
  r.tick(10);
  // you walk straight through where he is, at 1.3 m/s, for 20 s, crossing his way more than once
  let min = Infinity;
  r.tick(20, (t) => {
    const g = r.p.guest;
    if (g) { const dx = g.x - r.player.x, dz = g.z - r.player.z, d = Math.hypot(dx, dz); if (d > 0.05) { r.player.x += (dx / d) * Math.min(d, 1.3 / 30); r.player.z += (dz / d) * Math.min(d, 1.3 / 30); } min = Math.min(min, Math.hypot(g.x - r.player.x, g.z - r.player.z)); }
  });
  assert(r.p.stepAsides > 0, 'stepped aside');
  assert(min >= 0.5, `you walked into him: ${min.toFixed(2)} m`);
});

test('party guest: reduced motion means no spins (the small dance), the party ends with him back in his place', () => {
  const r = partyRoom(26, {reduced: true});
  r.tick(120);
  assert.equal(r.p.spins, 0);
  assert(r.p.visits >= 2);
  // the room goes quiet (closing, a quiet hour): he walks home and is handed back
  r.room.lively = () => false;
  r.tick(60);
  assert.equal(r.p.guest, null); assert.equal(r.st.released, 1);
  const g = r.groups[0].members.at(-1), h = r.st.recruited.home;
  assert(Math.hypot(g.x - h.x, g.z - h.z) < 1e-6 && g.heading === h.heading, 'in his place again');
});

test('party guest and greeting lines are PG (13+): loud and goofy, never drunk, rude or insulting', () => {
  const all = [...S.PARTY_GROUP, ...S.PARTY_YOU, ...S.PARTY_CHIPS, ...S.PARTY_ANSWERS, ...S.PARTY_IGNORED, ...S.PARTY_BYE, ...S.PARTY_GROANS,
    ...S.HELLO, ...S.HELLO_LATE, ...S.HELLO_DAY, ...S.HELLO_EVENING, ...S.HELLO_BAR, ...S.HELLO_LOT, ...S.GREET_BACK, ...S.GREET_REPLIES.flatMap((p) => [...p.chips, ...p.answers])];
  const bad = all.filter((l) => /drunk|wasted|tipsy|beer|booze|shots?\b|liquor|stupid|idiot|dumb|loser|ugly|shut up|hate|kiss|grab|touch|hug|damn|hell\b|sexy|hot\b/i.test(l));
  assert.deepEqual(bad, []);
});

// ------------------------------------------------------------------------------------------------ repair round
test('greeting: every line suits the hour (no "good night" by day, no "afternoon" in the morning)', () => {
  const all = [...S.HELLO, ...S.HELLO_LATE, ...S.HELLO_DAY, ...S.HELLO_EVENING, ...S.HELLO_BAR, ...S.HELLO_LOT];
  for (let h = 0; h < 24; h++) {
    const ok = S.helloFits(all, h);
    if (h >= 6 && h < 17) assert(!ok.some((l) => /night/i.test(l)), `night by day at ${h}: ${ok.filter((l) => /night/i.test(l))}`);
    if (!(h >= 12 && h < 17)) assert(!ok.some((l) => /afternoon/i.test(l)), `afternoon at ${h}`);
    assert(ok.length >= 8, `${ok.length} lines at ${h}`);
  }
  // in the room: 40 daytime greetings at the lot, none of them "night"
  for (let seed = 1; seed <= 40; seed++) {
    const r = greetRoom(seed, {venue: 'lot'}); r.st.hour = 10 + (seed % 6);
    r.lookAt(0, 3); r.tick(1.5);
    assert(!/night/i.test(r.st.said[0].text), `${r.st.hour}:00 "${r.st.said[0].text}"`);
  }
});

test('greeting: the partner\'s "Hey." comes once the hello has been read (Diamond Boulevard has one caption)', () => {
  let n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = greetRoom(seed); r.lookAt(0, 3); r.tick(5);
    const hello = r.st.said[0], hey = r.st.said.find((s) => s.text === 'Hey.');
    if (!hey) continue;
    n++;
    assert(hey.t - hello.t >= 2.95, `"Hey." ${(hey.t - hello.t).toFixed(2)} s after the hello`);
    assert(hey.t - hello.t < GREET.wait, 'and before the wait runs out');
  }
  assert(n >= 8, `"Hey." in ${n} of 40`);
});

test('party guest: a bystander next to a group keeps him off that side; he slides round people on the way, never through them', () => {
  const r = partyRoom(31);
  // a bystander just outside every group's ring, on each side, and a row of people across the middle of the floor
  for (const g of r.groups) for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) r.mk(500 + r.people.length, g.home.cx + Math.sin(a) * 1.9, g.home.cz + Math.cos(a) * 1.9);
  for (let x = -10; x <= 10; x += 2.5) r.mk(600 + r.people.length, x, 0.5);
  r.tick(300);
  assert(r.p.visits >= 2, `${r.p.visits} crashes`);
  assert(r.st.minCrash >= PARTY.room - 0.05, `crashed ${r.st.minCrash.toFixed(2)} m from someone`);
  assert(r.st.minAny >= 0.5, `came within ${r.st.minAny.toFixed(2)} m of someone`);
  assert(r.p.passes > 0, 'slid round someone');
});

test('party guest: called home (you joined his circle), he waits beside his place while you stand on it, then takes it', () => {
  const r = partyRoom(32);
  r.tick(30);
  assert(r.p.guest && r.p.phase !== 'off');
  assert(r.p.recall(), 'recalled');
  assert.equal(r.p.phase, 'home');
  const h = r.st.recruited.home;
  r.player.x = h.x + 0.1; r.player.z = h.z;
  let min = Infinity;
  r.tick(40, () => { const g = r.p.guest; if (g) min = Math.min(min, Math.hypot(g.x - r.player.x, g.z - r.player.z)); });
  assert(r.p.guest, 'still waiting while you stand there');
  assert.equal(r.st.released, 0);
  assert(min >= 0.7, `came within ${min.toFixed(2)} m of you`);
  r.player.x = 0; r.player.z = 0;
  r.tick(20);
  assert.equal(r.p.guest, null); assert.equal(r.st.released, 1);
  const g = r.groups[0].members.at(-1);
  assert(Math.hypot(g.x - h.x, g.z - h.z) < 1e-6, 'in his place');
  assert(r.p.recalls === 1 && r.p.report().log.some((l) => l.kind === 'home-wait'));
});

test('party guest: you joined his circle and stand a metre from his place: he comes all the way home, from wherever he is (2026-12-27)', () => {
  let home = 0, far = 0;
  for (let seed = 200; seed < 260; seed++) {
    const r = partyRoom(seed);
    r.tick(20 + (seed % 7) * 9);
    if (!r.p.guest || !r.p.recall()) continue;
    const h = r.st.recruited.home, a = seed * 2.4, d = 0.95 + (seed % 4) * 0.08;
    r.player.x = h.x + Math.sin(a) * d; r.player.z = h.z + Math.cos(a) * d;
    far++;
    r.tick(45);
    if (r.st.released) home++;
  }
  assert(far >= 50, `${far} called home`);
  assert.equal(home, far, `${home} of ${far} came home`);
});

test('a long night: the cooldown and crash bookkeeping stays small (people come and go)', () => {
  const r = greetRoom(41);
  let next = 1000;
  r.lookAt(0, 3);
  // every greeting is to "new" people: their ids change once it's over
  for (let i = 0; i < 150; i++) { r.tick(25); r.A.id = next++; r.B.id = next++; }
  assert(r.g.count >= 100, `${r.g.count} greetings`);
  assert(r.g['cool'].size <= 60, `${r.g['cool'].size} cooldowns kept`);
  const q = partyRoom(42);
  for (let i = 0; i < 360; i++) { q.tick(10); for (const m of q.people) if (m !== q.p.guest) m.id = next++; }
  assert(q.p.visits >= 40, `${q.p.visits} crashes`);
  assert(q.p['crashed'].size <= 60, `${q.p['crashed'].size} crash records kept`);
});

// ------------------------------------------------------------------------------------------------ the Mood pill
test('the Mood pill is gone from both venues\' on-foot screens (the needs panel stays, on Tab and in Tonight)', () => {
  const html = readFileSync('src/onfoot/sportsbar.html', 'utf8'), hud = readFileSync('src/onfoot/venues/sportsbar/hud.ts', 'utf8'), lot = readFileSync('src/onfoot/index.html', 'utf8');
  assert(!/id="needs"/.test(html) && !/#needs\b/.test(html), 'no #needs button or its style in sportsbar.html');
  assert(!/moodText|moodDot|Mood ·/.test(html + hud), 'no mood text or dot');
  assert(!/setNeeds\(/.test(hud) && !/\bonNeeds\b/.test(hud), 'nothing feeds it');
  assert(/id="needsSheet"/.test(html), 'the needs panel is still there');
  // (repair) and a phone can open it: a "Your needs" row in Tonight's sheet (Tab on a keyboard)
  assert(/id="tonightNeeds"/.test(html) && /onNeedsSheet\(\)/.test(hud), 'the Your needs row in Tonight');
  assert(!/id="needs"|Mood ·/.test(lot), 'Lot 57 has none either');
  for (const f of ['dist/sportsbar/sportsbar.html', 'dist/onfoot/index.html']) if (existsSync(f)) assert(!/id="needs"|Mood ·|moodDot/.test(readFileSync(f, 'utf8')), f + ' (the build) has no Mood pill');
});

test('the party dance and the head shake are clips of the shared pose layer', () => {
  const clips = readFileSync('src/onfoot/engine/sim/clips.ts', 'utf8');
  for (const c of ['party', 'party-small', 'shake']) assert(new RegExp(`case '${c}':`).test(clips), c);
  assert(/SOCIAL_CLIPS: ClipName\[\] = \['party', 'party-small', 'shake'\]/.test(clips));
});
