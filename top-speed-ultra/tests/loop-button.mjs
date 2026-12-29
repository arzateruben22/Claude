// Settings > Testing, "Ride the loop track" (src/game/testRide.ts), on a phone's screen, by the buttons a thumb would press.
//   node tests/loop-button.mjs [dist/artifact.html] [--public=<a build:public artifact.html>] [--shots=<dir>]
// The button from the menu to the landing; everything this device has saved, and the wallet, to the byte what they were: after a whole
// ride and its end, after leaving in the middle, after a second go, after the page went away up there; a drive under way is kept as Main
// menu keeps it; an ordinary run straight afterwards counts and has its ribbon, gems and all; and it is not there with owner mode off,
// nor (--public) in the build players get.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { tmpdir } from 'node:os';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const FILE = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/artifact.html'), PUBLIC = arg('public'), SHOTS = arg('shots');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const errors = [];
// (the artifact is the page's inside; whoever shows it puts this head on: without it a phone draws it as a desktop page, small)
const box = mkdtempSync(path.join(tmpdir(), 'loop-button-')); let pages = 0;
const whole = (file) => { const to = path.join(box, `p${pages++}.html`); writeFileSync(to, '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' + readFileSync(file, 'utf8')); return to; };
const open = async (file, hash = '', owner = undefined) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript((owner) => {
    if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', qualityChosen: true, v: 6, adaptive: false, graphicsCheck: 'done', tile: 'free', ...(owner === undefined ? {} : { owner }) }));
    window.told = []; for (const k of ['ocu:activity', 'ocu:found']) addEventListener(k, (e) => window.told.push(k + ' ' + JSON.stringify(e.detail)), true);
  }, owner);
  const page = await ctx.newPage(); page.setDefaultTimeout(300000); page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(whole(file)).href + hash); await menu(page);
  return page;
};
const menu = async (page) => { await page.waitForFunction(() => window.__game?.net && window.__game.inAttract && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 300 }); await page.waitForTimeout(1500); };
const driving = (page) => page.waitForFunction(() => !window.__game.inAttract && !window.__game.starting && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 300 });
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const press = async (page, name, scope = page) => { const b = scope.getByRole('button', { name, exact: true }).first(); await b.scrollIntoViewIfNeeded(); await b.tap(); };
/** all this device has saved, and what the game holds of it */
const saved = (page) => page.evaluate(() => { const g = window.__game; return { box: Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])), mind: JSON.stringify([g.profile.p, g.progress.s]) }; });
// (not the menu's own mark while a phone's full car model settles, src/game/fullModel.ts: written as the menu builds one, gone six seconds
// later, and nothing to do with the ride)
const same = (a, b, when) => { for (const k of new Set([...Object.keys(a.box), ...Object.keys(b.box)])) if (k !== 'tsu.fullModel') assert.equal(b.box[k], a.box[k], `${when}: ${k}`); assert.deepEqual(JSON.parse(b.mind), JSON.parse(a.mind), `${when}: what the game holds`); console.log(`  same to the byte ${when} (${Object.keys(b.box).length} entries)`); };
const testing = async (page) => { if (await page.locator('.s-pick').isVisible()) await page.locator('.s-pick select').selectOption('testing'); else await page.locator('.s-rail .s-tab', { hasText: 'Testing' }).tap(); await page.locator('#set-testing').waitFor(); };
const tapRide = async (page) => { await press(page, 'Settings'); await page.locator('.panel.settings').waitFor(); await testing(page); await page.locator('#ride-loop').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot(page, 'testing'); await page.locator('#ride-loop').tap(); await driving(page); };
/** drives on, in the ribbon's lane, until `till` says so (or `most` s) */
const go = async (page, till, most = 60) => { for (let t = 0; t < most; t += 0.5) { const r = await page.evaluate((till) => { const g = window.__game, L = g.loop; if (g.over || new Function('g', 'L', 'return ' + till)(g, L)) return true; if (L.live) g.apLane = L.log.at(-1).lane; g.fastForward(0.5, {}, 68); return false; }, till); if (r) return t; } return most; };
const facts = (page) => page.evaluate(() => { const g = window.__game, L = g.loop; return { test: g.testRide, mode: g.mode, heat: g.pur.heat, over: g.over, attract: g.inAttract, open: g.drops.finds.open, log: L.log.at(-1), found: { ...g.drops.finds.run }, told: window.told, panel: !!document.querySelector('.panel.settings') }; });
const pause = async (page) => { await page.evaluate(() => window.__game.setPaused(true)); await page.locator('.panel.paused').waitFor(); };
/** the run ended by the pause screen's End drive, unless it has ended already (the traffic is the run's own) */
const finish = async (page, name) => { if (!(await page.evaluate(() => { const g = window.__game; if (!g.over) g.setPaused(true); return g.over; }))) { await pause(page); if (name) await shot(page, name); await press(page, 'End drive'); } return card(page); };
const card = async (page) => { await page.locator('.panel.result').waitFor(); return page.locator('.panel.result').innerText(); };

/** `drive` until the car is in the ribbon. The traffic is the run's own, so now and then a run ends before that (about 3 in 100: v117,
 *  68 rides): then its card says why, and it is ridden again from there, twice at most. A run still going without its ride is a failure */
const aboard = async (page, drive = () => go(page, 'L.riding && L.gold > 0')) => {
  for (let again = 0; ; again++) {
    const was = await drive(), s = await page.evaluate(() => { const g = window.__game, L = g.loop; return { over: g.over, riding: L.riding, collisions: g.collisions, mph: Math.round(g.phys.vx * 2.237), log: L.log.at(-1) }; });
    if (s.riding) return was;
    assert.ok(s.over, `not in the ribbon, and the run goes on: ${JSON.stringify(s)}`);
    const why = (await card(page)).replace(/\s+/g, ' ').slice(0, 90); console.log(`  the run ended before the ribbon: "${why}", ${s.collisions} collisions, ${s.mph} mph, the ribbon ${s.log ? `"${s.log.end}"` : 'not there yet'}`);
    assert.ok(again < 2, 'three runs in a row ended before the ribbon');
    await press(page, 'Ride again'); await driving(page);
  }
};

try {
  let page = await open(FILE);
  await page.evaluate(() => { const g = window.__game; g.profile.reward(420, 5150); g.progress.s.miles = 12.5; g.progress.s.streak.count = 3; g.profile.save(); g.progress.save(); });       // (somebody who has played: this is what there is to keep)
  await page.reload(); await menu(page);                                // (and its wallet: the first mile's gems come as the page opens)
  await page.evaluate(() => { window.__game.profile.save(); window.__game.progress.save(); });
  const before = await saved(page); assert.ok(Object.values(before.box).some((v) => v.includes('"gems":100')), 'a wallet with gems in it');
  console.log('a whole ride');
  await tapRide(page);
  let f = await facts(page); assert.deepEqual([f.test, f.mode, f.heat, f.open, f.panel], [true, 'survival', 5, false, false], JSON.stringify(f));
  const over = () => page.evaluate(() => window.__game.over);
  const [came, took] = await aboard(page, async () => {
    const came = await go(page, 'L.log.length', 20); if (await over()) return [came, came];
    assert.ok(came <= 10, `the ribbon came after ${came} s`);
    await page.waitForTimeout(1200); await go(page, 'L.laid.s0 - g.phys.s < 170', 10); await page.waitForTimeout(400); await shot(page, 'ribbon');
    const took = came + await go(page, 'L.riding', 20); if (!(await over())) assert.ok(took < 20, `on it after ${took} s`);
    return [came, took];
  });
  await go(page, 'L.gold > 2 || L.t > 9', 20); await page.waitForTimeout(400); await shot(page, 'ride');
  await go(page, '!L.riding'); f = await facts(page); assert.equal(f.log.end, 'landed', JSON.stringify(f.log)); assert.ok(f.log.gold > 0 && f.log.silver === 0 && f.log.laid === 40, 'its gems are gold'); await go(page, 'false', 1);
  console.log(`  came within ${came} s, on it within ${took} s, landed after ${f.log.secs} s with ${f.log.gold} gold`);
  const text = await finish(page, 'paused'); await shot(page, 'card'); console.log('  card: ' + text.replace(/\s+/g, ' '));
  assert.match(text, /Loop ride · nothing is saved/); assert.doesNotMatch(text, /gem|cash|\+\d|road points|personal best|New best|#1|Share/i);
  same(before, await saved(page), 'after a whole ride');
  console.log('a second go, from the card, left in the middle');
  await press(page, 'Ride again'); await driving(page); f = await facts(page); assert.ok(f.test && !f.open && f.heat === 5);
  await aboard(page);
  await pause(page); await press(page, 'Restart'); await driving(page); f = await facts(page); assert.ok(f.test && !f.open && f.log === undefined, 'Restart is a test ride too');
  same(before, await saved(page), 'after a second go, and Restart in the middle');
  await page.evaluate(() => window.__game.restart()); await driving(page); assert.ok((await facts(page)).test, "and so is the game's own restart");
  await aboard(page); await finish(page); await press(page, 'Main menu'); await menu(page);
  f = await facts(page); assert.equal(f.test, false); assert.deepEqual(f.told, [], 'no goal and no claim was told to the wallet'); assert.deepEqual(f.found, { gems: 0, cash: 0 });
  same(before, await saved(page), 'after ending it up there, and Main menu');
  await page.evaluate(() => { window.__game.profile.save(); window.__game.progress.save(); });
  same(before, await saved(page), 'and after the next save of everything');
  console.log('the page goes away up there');
  await tapRide(page); await aboard(page); await page.reload(); await menu(page);
  same(before, await saved(page), 'after the page went away in the middle of a ride');

  console.log('an ordinary run, then the button in the middle of it');
  const start = async () => { await page.evaluate(() => { const g = window.__game; void g.start('survival', 'I-405 South', 'medium', { explicitStart: true }); }); await driving(page); f = await facts(page); assert.deepEqual([f.test, f.open, f.heat], [false, true, 1], 'an ordinary run'); };
  const wander = (secs) => page.evaluate((secs) => { const g = window.__game; g.floorRule = false; g.endRun = () => {}; for (let t = 0; t < secs; t += 0.5) g.fastForward(0.5, {}, 55 + (t % 2) * 4); g.setPaused(true); delete g.endRun; }, secs);
  await start(); await wander(65); await page.locator('.panel.paused').waitFor();
  const mid = await saved(page); assert.notEqual(mid.mind, before.mind, 'the ordinary run counts');
  await page.locator('.pause-tiles button', { hasText: 'Settings' }).tap(); await testing(page); await page.locator('#ride-loop').tap(); await page.waitForTimeout(300); await driving(page);
  const kept = await saved(page), bests = Object.keys(kept.box).filter((k) => kept.box[k] !== before.box[k]);
  assert.ok((await facts(page)).test); assert.equal(kept.mind, mid.mind); assert.ok(bests.includes('tsu.profile') && JSON.parse(kept.box['tsu.profile']).distance > 1000, 'the drive that was under way is kept: ' + bests);
  console.log('  kept of it as it was left: ' + bests.join(', '));
  await go(page, 'L.riding'); await go(page, '!L.riding'); await finish(page);
  same(kept, await saved(page), 'after a ride that ended a drive'); await press(page, 'Main menu'); await menu(page);

  console.log('an ordinary run straight afterwards');
  await page.evaluate(() => { window.told.length = 0; });
  await start(); assert.equal(await page.evaluate(() => window.__game.loop.free), false);
  // (one of the few that may meet it, Heat 5 held for its minute: the rest is the game's own)
  await page.evaluate(() => { const g = window.__game, L = g.loop; L.chosen = true; L.ready(false); g.floorRule = false; g.drops.quietRing = true; g.pur.free = 99; g.chase.setHeat(5); g.pur.heat = 5; g.copTune(); g.traffic.share = g.chase.thin; g.chase.bar.held = 60; g.chase.rules.waves = g.chase.rules.jets = false; g.endRun = () => {}; });
  await go(page, 'L.log.length', 40); await go(page, 'L.riding', 20); await go(page, '!L.riding'); await page.evaluate(() => { delete window.__game.endRun; }); f = await facts(page);
  assert.equal(f.log?.end, 'landed', JSON.stringify(f)); await page.waitForTimeout(1500);
  const plain = await finish(page), after = await saved(page); console.log('  card: ' + plain.replace(/\s+/g, ' ').slice(0, 420));
  assert.match(plain, /\+\d+ Ultra Gem/); assert.doesNotMatch(plain, /Loop ride/);
  const p0 = JSON.parse(kept.mind)[0], p1 = JSON.parse(after.mind)[0]; assert.equal(p1.runs, p0.runs + 1); assert.ok(p1.distance > p0.distance && p1.credits > p0.credits && p1.xp > p0.xp);
  assert.ok(after.box['tsu.loop'] && !kept.box['tsu.loop'], 'the day of its ribbon is written now, and only now'); assert.ok(f.told.some((t) => t.startsWith('ocu:found') && t.includes('"ride"')), 'and its gems are claimed');
  console.log(`  counts: runs ${p0.runs} to ${p1.runs}, cash +${(p1.credits - p0.credits).toFixed(0)}, xp +${(p1.xp - p0.xp).toFixed(0)}, ${f.log.gold} gold; saved: ${Object.keys(after.box).filter((k) => after.box[k] !== kept.box[k]).join(', ')}`);
  await page.context().close();

  // ---- where it is not
  const none = async (page, what, tab) => {
    await press(page, 'Settings'); await page.waitForTimeout(400);
    const tabs = await page.locator('.s-pick option').evaluateAll((o) => o.map((e) => e.textContent)); assert.equal(tabs.includes('Testing'), tab, tabs.join());
    if (tab) { await testing(page); await shot(page, 'testing-owner-off'); }
    assert.equal(await page.locator('#ride-loop').count(), 0); assert.doesNotMatch(await page.locator('.panel.settings').innerText(), /loop track/i);
    assert.equal(await page.evaluate(() => window.__game.rideLoop()), false); await page.waitForTimeout(1500); assert.ok(await page.evaluate(() => window.__game.inAttract), 'nothing started');
    await page.evaluate(() => { const g = window.__game; void g.start('survival', 'I-405 South', 'medium', { explicitStart: true, testRide: true }); }); await driving(page); f = await facts(page);
    assert.deepEqual([f.test, f.open, f.heat], [false, true, 1], 'asked for by hand it is an ordinary run'); console.log(`${what}: no button, and no way to start it`); await page.context().close();
  };
  await none(await open(FILE, '#owner=0'), 'owner mode off', true);
  if (PUBLIC) {
    const html = readFileSync(PUBLIC, 'utf8'); for (const t of ['Ride the loop track', 'ride-loop', 'Ride again', 'nothing is saved']) assert.ok(!html.includes(t), 'in the public page: ' + t);
    await none(await open(path.resolve(PUBLIC), '#owner=1', true), "the players' build", false);
  }
  assert.deepEqual(errors, []); console.log('PASS');
} finally { await browser.close(); }
