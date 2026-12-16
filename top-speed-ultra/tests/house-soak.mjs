// The drive soak (PROJECT_OC_HOUSE.md section 14.3): how much cash an ACTIVE mile really pays in the built game, the one
// number the house's free-path simulator assumes (data.json assumptions.cashPerMile: low 10, mid 14, high 20). It drives
// dist/top-speed-ultra.html headless (Chromium, SwiftShader) with the suite's autopilot through window.__game.fastForward,
// in Free Drive at three cruise speeds and in a Pursuit run, with the daily goals, the all-three bonus and the weekly
// challenge marked done first (the simulator pays those separately, from progress.ts's own numbers), and reads the
// profile's credits and counters and Progress's active miles before and after each stretch. Then it reruns the
// simulator and the shipped-code engine (tests/house-engine.mjs) at the measured number.
//
//   npm run build && node tests/house-soak.mjs              about 5 minutes here (software rendering shares the CPU)
//   node tests/house-soak.mjs --secs=600                    seconds of simulated driving per stretch (default 480)
//   GAME_HTML=path/to/build.html node tests/house-soak.mjs  another build
//
// Nothing is rendered while it drives (the game is paused; fastForward runs the simulation only), so the frame count is
// the boot's. The result table goes to stdout and tests/out/house-soak.json.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { register } from 'node:module';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html');
const OUT = path.join(ROOT, 'tests', 'out');
const SECS = Number((process.argv.find((a) => a.startsWith('--secs=')) ?? '--secs=480').slice(7));
if (!existsSync(GAME)) { console.log(`no build at ${GAME}: npm run build first`); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const launchArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args: launchArgs }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launchArgs }));
const t0 = Date.now();
const errors = [];
let ctx = null, page = null;
// a fresh context per mode (empty storage, so each starts as a new player would), booted to the menu
async function boot() {
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  // the regression suite's settings: standard Low, moderate traffic
  await ctx.addInitScript(() => localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'day', weather: 'clear', handling: 0.35 })));
  page = await ctx.newPage();
  page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => errors.push(String(e)));
  const b0 = Date.now();
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  return (Date.now() - b0) / 1000;
}
const bootS = await boot();

async function start(label) {
  if (label === 'Pursuit') await page.locator('.mode-cell.pursuit > [role="radio"]').click();
  else await page.getByRole('radio', { name: new RegExp(label) }).click();
  await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => window.__game.skipIntro?.());
}

// in the page: drive `secs` simulated seconds at `cruise` m/s, routing from freeway to freeway, and account for every
// cash the profile was paid (its own counters: profile.ts add pays distance / 200, a near miss 10, a clean pass 3, an
// interchange 15, a first drive on a freeway 50, times the run's cash multiplier; progress.ts pays the speed bonus)
function stretch({ secs, cruise, density }) {
  const g = window.__game, pr = g.progress, pf = g.profile;
  if (density) g.updateSettings({ ...g.settings, density });
  g.setPaused(true);
  // the simulator pays goals, the all-three bonus, the streak and the weekly challenge from progress.ts's numbers: done here
  const goalsDone = () => { for (const x of pr.goals().daily) x.done = true; pr.s.daily.bonus = true; const w = pr.goals().weekly; if (w) w.done = true; };
  goalsDone();
  const snap = () => { const p = pf.p; return { c: p.credits, d: p.distance, m: pr.s.miles, n: p.nearMisses, cp: p.cleanPasses, i: p.interchanges, f: p.freeways.length, col: p.collisions }; };
  const a = snap(), targets = ['I-5 North', 'CA-55 North', 'CA-22 East', 'CA-57 North', 'I-405 South', 'CA-91 East', 'I-5 South', 'CA-73 South', 'I-405 North', 'CA-55 South'];
  let k = 0, t = 0, slow = 0, replaced = 0, vmax = 0, vsum = 0, heatMax = 0, ended = false;
  const route = () => { for (let j = 0; j < targets.length; j++) { const tg = targets[(k + j) % targets.length]; if (tg !== g.path.label && g.navigateTo(tg)) { k += j + 1; return; } } k++; };
  route();
  while (t < secs) {
    g.fastForward(1, {}, cruise); t++;
    if (g.over) { ended = true; break; }
    if (g.pur?.on) heatMax = Math.max(heatMax, g.pur.heat);
    const v = Math.abs(g.phys.vx); vmax = Math.max(vmax, v); vsum += v;
    if (!g.route.length || (g.path.main && g.path.label === targets[(k - 1 + targets.length) % targets.length])) route();
    slow = v < 5 ? slow + 1 : 0;
    if (slow > 8) { const m = g.findMain(targets[k % targets.length]); if (m) { g.placeCar(m, m.len * 0.3, 1, cruise * 0.8); replaced++; route(); } slow = 0; }
    if (t % 60 === 0) goalsDone();
  }
  const b = snap(), mult = g.cashMult, MI = 1609.344;
  const parts = {
    distance: (b.d - a.d) / 200 * mult, nearMiss: 10 * (b.n - a.n) * mult, cleanPass: 3 * (b.cp - a.cp) * mult,
    interchange: 15 * (b.i - a.i) * mult, firstFreeway: 50 * (b.f - a.f) * mult,
  };
  const total = b.c - a.c, known = Object.values(parts).reduce((x, y) => x + y, 0);
  parts.speedAndOther = total - known;               // progress.ts's speed bonus (and any pay this list does not name)
  return { secs: t, ended, cruise, mph: Math.round(cruise * 2.236936), avgMph: Math.round(vsum / Math.max(1, t) * 2.236936), maxMph: Math.round(vmax * 2.236936), activeMi: b.m - a.m, distMi: (b.d - a.d) / MI, cash: total, parts, collisions: b.col - a.col, replaced, heatMax, mult, density: g.settings.density };
}

const rows = [];
const run = async (name, o) => {
  const t1 = Date.now();
  const r = await page.evaluate(stretch, o);
  r.name = name; r.realS = (Date.now() - t1) / 1000;
  r.perMile = r.cash / r.activeMi; r.perMileRepeat = (r.cash - r.parts.firstFreeway) / r.activeMi;
  rows.push(r);
  console.log(`  ${name}: ${r.activeMi.toFixed(2)} active mi of ${r.distMi.toFixed(2)} driven in ${r.secs} s (avg ${r.avgMph} mph), ${r.cash.toFixed(0)} cash = ${r.perMile.toFixed(2)} a mile (${r.perMileRepeat.toFixed(2)} without first-freeway bonuses)  [${r.realS.toFixed(0)} s]`);
};

console.log(`house soak: ${path.relative(ROOT, GAME)}, booted in ${bootS.toFixed(0)} s; ${SECS} simulated seconds per stretch`);
await start('Free Drive');
await run('Free Drive, moderate traffic, 75 mph cruise', { secs: SECS, cruise: 33.5, density: 'moderate' });
await run('Free Drive, moderate traffic, 110 mph cruise', { secs: SECS, cruise: 49, density: 'moderate' });
await run('Free Drive, moderate traffic, 160 mph cruise', { secs: SECS, cruise: 71.5, density: 'moderate' });
console.log(`  (a fresh page for Pursuit: booted in ${(await boot()).toFixed(0)} s)`);
await start('Pursuit');
{
  // Pursuit runs end in a bust: run after run (Game.restart, as the end card's Restart does) until SECS simulated seconds,
  // then one row for them all
  const runs = [], t1 = Date.now();
  let left = SECS;
  for (let k = 0; k < 20 && left > 0; k++) {
    if (k > 0) {
      await page.evaluate(() => window.__game.restart());
      await page.waitForFunction(() => !window.__game.over && !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
      await page.evaluate(() => window.__game.skipIntro?.());
    }
    const r = await page.evaluate(stretch, { secs: left, cruise: 49 });
    runs.push(r); left -= r.secs;
    if (!r.ended) break;
  }
  const sum = (f) => runs.reduce((a, r) => a + f(r), 0);
  const r = { ...runs[0], name: `Pursuit (Medium heat), 110 mph cruise, ${runs.length} runs (${runs.map((x) => `${x.secs} s to heat ${x.heatMax}`).join(', ')})`, secs: sum((x) => x.secs), ended: false,
    activeMi: sum((x) => x.activeMi), distMi: sum((x) => x.distMi), cash: sum((x) => x.cash), collisions: sum((x) => x.collisions), heatMax: Math.max(...runs.map((x) => x.heatMax)),
    avgMph: Math.round(sum((x) => x.avgMph * x.secs) / Math.max(1, sum((x) => x.secs))), realS: (Date.now() - t1) / 1000,
    parts: Object.fromEntries(Object.keys(runs[0].parts).map((k) => [k, sum((x) => x.parts[k])])) };
  r.perMile = r.cash / r.activeMi; r.perMileRepeat = (r.cash - r.parts.firstFreeway) / r.activeMi;
  rows.push(r);
  console.log(`  ${r.name}: ${r.activeMi.toFixed(2)} active mi in ${r.secs} s (avg ${r.avgMph} mph), ${r.cash.toFixed(0)} cash = ${r.perMile.toFixed(2)} a mile  [${r.realS.toFixed(0)} s]`);
}
await ctx.close(); await browser.close();

// the blend: a regular player's minute is mostly cruising, some flat out, and a Pursuit run on half the days (the
// simulator's regular player: 70 s a day above 150 mph of 45 miles). Weights by active miles: 40 % at 75 mph, 35 % at
// 110, 10 % at 160 (the fast-goal seconds), 15 % in Pursuit. Repeatable pay only (first-freeway bonuses are once each).
const W = [0.40, 0.35, 0.10, 0.15];
const blend = rows.reduce((a, r, i) => a + W[i] * r.perMileRepeat, 0);
const allIn = rows.reduce((a, r, i) => a + W[i] * r.perMile, 0);
console.log('\n| Stretch | Active mi | Avg mph | Cash | Distance pay | Near misses | Clean passes | Interchanges | First freeways | Speed bonus and other | Cash per active mile | Without first-freeway |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const r of rows) console.log(`| ${r.name}${r.ended ? ' (run ended)' : ''}${r.heatMax ? `, heat ${r.heatMax}` : ''} | ${r.activeMi.toFixed(2)} | ${r.avgMph} | ${r.cash.toFixed(0)} | ${r.parts.distance.toFixed(0)} | ${r.parts.nearMiss.toFixed(0)} | ${r.parts.cleanPass.toFixed(0)} | ${r.parts.interchange.toFixed(0)} | ${r.parts.firstFreeway.toFixed(0)} | ${r.parts.speedAndOther.toFixed(0)} | ${r.perMile.toFixed(2)} | ${r.perMileRepeat.toFixed(2)} |`);
const freeOnly = (0.40 * rows[0].perMileRepeat + 0.35 * rows[1].perMileRepeat + 0.10 * rows[2].perMileRepeat) / 0.85;
console.log(`\nblend (40 % at 75 mph, 35 % at 110, 10 % at 160, 15 % Pursuit, by active miles): ${blend.toFixed(2)} cash a mile repeatable, ${allIn.toFixed(2)} with this session's first-freeway bonuses; Free Drive alone ${freeOnly.toFixed(2)}. The simulator assumes 10 / 14 / 20 (low / mid / high)`);

// the free path again at the measured number: the simulator (200 seeds) and the shipped code (20 seeds)
const cash = Math.round(blend * 10) / 10;
const sim = execFileSync(process.execPath, [path.join(ROOT, 'tests/house-sim.mjs'), `--cash=${cash}`, '--only=regular, free', '--runs=200'], { encoding: 'utf8', timeout: 900000 });
console.log(`\nnode tests/house-sim.mjs --cash=${cash} --only='regular, free'\n` + sim.split('\n').filter((l) => /^\| regular|^OC Ultra|^\| Player|^\| ---/.test(l)).slice(0, 6).join('\n'));
register('data:text/javascript,' + encodeURIComponent(`
  import { existsSync, readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
  export async function resolve(spec, ctx, next) {
    if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:') && !/\\.[a-z]+$/.test(spec)) {
      for (const suf of ['.ts', '/index.ts']) { const u = new URL(spec + suf, ctx.parentURL); if (existsSync(fileURLToPath(u))) return next(u.href, ctx); }
    }
    return next(spec, ctx);
  }
  export async function load(url, ctx, next) {
    if (url.startsWith('file:') && url.endsWith('.json') && !ctx.importAttributes?.type) return { format: 'module', source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8'), shortCircuit: true };
    return next(url, ctx);
  }`));
let engine = null;
try {
  const H = await import('../src/game/house/index.ts');
  const { runEngine } = await import('./house-engine.mjs');
  const lm = []; for (let seed = 1; seed <= 20; seed++) lm.push(runEngine(H, { seed, weeks: 80, cashPerMile: cash }).landmark);
  const q = (p) => { const a = lm.filter((x) => x != null).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : null; };
  engine = { min: q(0), median: q(0.5), p90: q(0.9), reached: lm.filter((x) => x != null).length };
  console.log(`shipped code (tests/house-engine.mjs, 20 seeds) at ${cash} a mile: Landmark week min ${engine.min}, median ${engine.median}, p90 ${engine.p90} (${engine.reached} of 20 reached it by week 80)`);
} catch (e) { console.log('the engine run needs node --experimental-strip-types: ' + e.message.split('\n')[0]); }
writeFileSync(path.join(OUT, 'house-soak.json'), JSON.stringify({ game: path.relative(ROOT, GAME), bootS, secs: SECS, rows, weights: W, blend, allIn, freeOnly, cash, engine, pageErrors: errors }, null, 1));
console.log(`\npage errors: ${errors.length}${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}; total ${((Date.now() - t0) / 1000).toFixed(0)} s; tests/out/house-soak.json`);
process.exit(errors.length ? 1 : 0);
