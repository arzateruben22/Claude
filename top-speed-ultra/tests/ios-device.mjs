// Synthetic host readings, plus the actual WebView sampling expression in Chromium.
// No native compilation or device measurements are performed by this test.
import { unpackPage } from '../scripts/pack.mjs';
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { report } from '../ios-app/scripts/device-report.mjs';

const shell = readFileSync('ios-app/ios/App/App/SceneDelegate.swift','utf8');
let depth = 0;
const release = shell.split('\n').filter(line => {
  if (/^\s*#if /.test(line)) {
    if (!depth) assert.match(line, /#if DEBUG$/);
    depth++;
  }
  if (/^\s*#endif/.test(line)) { depth--; return false; }
  return !depth;
}).join('\n');
assert.equal(depth, 0);
assert.doesNotMatch(release, /OC_DEVICE|DeviceTrace|batteryLevel|thermalState|task_info|gameSample/);
assert.match(shell, /arguments\.contains\("-OCDeviceTrace"\)/);
assert.match(shell, /timer\?\.invalidate\(\)/);
assert.match(shell, /isBatteryMonitoringEnabled = wasMonitoring/);
console.log('PASS static Debug guard, opt-in and teardown checks');

const sample = shell.match(/static let gameSample = """\n([\s\S]*?)\n\s*"""/)[1];
const start = { event: 'start', seconds: 0, battery: 80, thermal: 0, hostBytes: 70 * 1048576, unplugged: true };
const game = { scene: 'city', mode: 'free', quality: 'high', frameMs: 16.7, workMs: 4, fps: 60 };
const row = { ...start, event: 'sample', seconds: 5, game };
const end = { ...start, event: 'stop', seconds: 302, battery: 78 };
const line = item => 'console> OC_DEVICE ' + JSON.stringify(item) + '\n';
const text = [
  start, row, { ...row, seconds: 10, game: { ...game, scene: 'paused', frameMs: 250 } },
  { ...row, seconds: 15, hostBytes: 100 * 1048576, thermal: 2, game: { ...game, frameMs: 40, fps: 25 } },
  { ...row, seconds: 20, game: null }, end,
  { ...start, unplugged: false, simulator: true }, { ...row, battery: undefined, game: { ...game, mode:'pursuit' } },
].map(line).join('unrelated output\n');
const [a, b] = report(text);
assert.deepEqual(a, { simulator: false, complete: true, seconds: 302, missingGameSamples: 1, peakHostMiB: 100,
  peakThermalState: 'serious', lowPowerObserved: false, unplugged: true, batteryDropPoints: 2,
  drives: [{ scene:'city free high', samples:2, medianFps:25, medianFrameMs:16.7, p95FrameMs:40, medianWorkMs:4 }] });
assert(!b.complete && b.simulator && b.batteryDropPoints === null && b.drives[0].scene === 'city pursuit high');
assert.equal(report(line(start)+line({...end, unplugged:false}))[0].batteryDropPoints,null);
assert.equal(report(line(start)+line({...end, battery:undefined}))[0].batteryDropPoints,null);
assert.throws(() => report(''), /No OC_DEVICE/);
assert.throws(() => report(line(row)), /Missing/);
assert.throws(() => report(line(start) + line(row) + line({...end,seconds:1})), /out-of-order/);
console.log('PASS synthetic sessions, unplugged battery, thermal maximum, host footprint, pause, gaps and malformed records');

const html = process.argv[2] || 'ios-app/www/index.html';
assert(!unpackPage(readFileSync(html, 'utf8')).includes('OC_DEVICE'));
const browser = await chromium.launch({ args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile:true, hasTouch:true });
  page.setDefaultTimeout(600000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    // Use the app-build.mjs returning-player fixture. The first-launch ad
    // consent prompt otherwise covers Free Drive in the empty browser profile.
    localStorage.setItem('ocu.ads.consent', JSON.stringify({ tracking: 'unavailable', personalized: false, umpRequired: false }));
    localStorage.setItem('tsu.settings',JSON.stringify({ v:7, quality:'low', style:'retro', qualityChosen:true, look:'ultra', adaptive:false, time:'day', weather:'clear' }));
    localStorage.setItem('tsu.bench',JSON.stringify({ v:1, quality:'low', scale:1, target:60, skipped:true, at:'2026-11-24', rounds:[] }));
  });
  await page.goto(pathToFileURL(html).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
  const menu = await page.evaluate(sample);
  assert.equal(menu.scene, 'menu');
  console.log('Sampler ready at main menu');
  await page.getByRole('radio',{name:/Free Drive/}).click();
  await page.getByRole('button',{name:'Start run',exact:true}).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar') && window.__game.perf.fps > 0);
  console.log('Free Drive started');
  const drive = await page.evaluate(sample);
  assert.deepEqual([drive.scene,drive.mode,drive.quality],['freeway','free','retro']);
  assert(drive.fps > 0 && drive.frameMs > 0);
  await page.evaluate(() => window.__game.setPaused(true));
  const pause = await page.evaluate(sample);
  assert.equal(pause.scene,'paused');
  assert.deepEqual(errors,[]);
  console.log('PASS iOS HTML menu, Free Drive, pause and sample fields on SwiftShader',JSON.stringify(drive));
} finally { await browser.close(); }
