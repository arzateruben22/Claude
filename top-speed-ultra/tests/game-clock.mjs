// The game's running clock (src/game/gameClock.ts; owner, 2026-12-28: "super fast paced day and night game"). No browser:
//   node tests/game-clock.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const load = async (contents) => import('data:text/javascript;base64,' + Buffer.from((await build({ stdin: { contents, resolveDir: 'src', loader: 'ts' }, bundle: true, format: 'esm', write: false, define: { 'import.meta.env': '{}' }, logLevel: 'silent' })).outputFiles[0].text).toString('base64'));
const G = await load("export * from './game/gameClock'"), deg = 180 / Math.PI;

test('a day takes DAY_MINUTES of play, the dark hours the larger share, and nothing in it jumps', () => {
  G.setGameClock(G.START_HOUR, 3); let dark = 0, step = 0, turn = 0, p = G.gameSun(G.gameNow().hour), h = G.gameNow().hour, days = 0;
  for (let s = 0; s < G.DAY_MINUTES * 60; s++) {
    G.skipGameClock(1); const n = G.gameNow(), q = G.gameSun(n.hour), a = Math.abs(q.az - p.az);
    if (q.alt < 0) dark++; if (n.hour < h) days++; step = Math.max(step, (n.hour - h + 24) % 24); turn = Math.max(turn, Math.abs(q.alt - p.alt), Math.min(a, 2 * Math.PI - a)); p = q; h = n.hour;
  }
  assert.ok(Math.abs(G.gameNow().hour - G.START_HOUR) < 1e-6 && G.gameNow().day === 4 && days === 1, `after a day: ${G.gameNow().hour}, day ${G.gameNow().day}`);
  assert.ok(dark / 60 > G.DAY_MINUTES * 0.55 && dark / 60 < G.DAY_MINUTES * 0.62, `${(dark / 60).toFixed(1)} minutes from sunset to sunrise`);
  assert.ok(step < 0.03 * 24 / G.DAY_MINUTES && turn * deg < 0.4 * 24 / G.DAY_MINUTES, `the most in a second: ${step} h, ${turn * deg} degrees`);
});
test('a session starts shortly before sunset', () => {
  G.setGameClock(G.START_HOUR); let s = 0; while (G.gameSun(G.gameNow().hour).alt > 0) { G.skipGameClock(1); s++; }
  assert.ok(s > 45 && s < 150, `${s} s to sunset`);
});
test("the sun goes through the hours the game's looks were made at", () => {
  for (const [h, alt, az] of [[6.5, 4, 100], [12.5, 55, 195], [19.5, 5.5, 292], [23, -28, 330]]) { const s = G.gameSun(h); assert.ok(Math.abs(s.alt * deg - alt) < 3.5 && Math.abs(s.az * deg - az) < 13, `${h}: ${s.alt * deg}, ${s.az * deg}`); }
});
test('only play moves it: a pause, the menu or a page put away is no time at all', () => {
  G.setGameClock(12); G.runGameClock(1000); const a = G.gameNow().hour; G.runGameClock(1016); const b = G.gameNow().hour; G.runGameClock(3600e3); const c = G.gameNow().hour;
  assert.ok(b > a && c - b < (b - a) * 7, `${a}, ${b}, ${c}`); G.runGameClock(3600e3); assert.equal(G.gameNow().hour, c, 'the drive and the walk on one frame count it once');
});
test('a save from before the clock ran moves to it once; an hour held since (the owner\'s copy) stays', async () => {
  const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }; globalThis.location ??= { search: '', hash: '', protocol: 'https:', href: 'https://x/' }; globalThis.matchMedia ??= () => ({ matches: false });
  const S = await load("export { loadSettings, saveSettings } from './game/settings'");
  const first = S.loadSettings(); assert.equal(first.time, 'live', 'a first visit');
  store['tsu.settings'] = JSON.stringify({ ...first, v: 9, time: 'night' }); assert.equal(S.loadSettings().time, 'live', 'a save from before');
  store['tsu.settings'] = JSON.stringify({ ...first, v: 10, time: 'night' }); assert.equal(S.loadSettings().time, 'night', 'held since');
});
