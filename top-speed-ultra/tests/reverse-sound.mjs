// CPU only. The reverse sound (owner, 2026-12-16: "fix the reverse sound to not sound so sharp when reversing").
// Backing up is the brake held at a standstill: full throttle in reverse gear, revving to the redline. The engine's voice
// in reverse must be lower, darker, quieter and smooth at the limiter; forward it must be exactly what it was.
import {build} from 'esbuild';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const {outputFiles} = await build({stdin:{resolveDir:process.cwd(),contents:`export {engineVoice, windLevel, tyreLevel} from './src/game/audio/AudioEngine';`},
  write:false,bundle:true,format:'esm',platform:'node'});
const {engineVoice, windLevel, tyreLevel} = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

// the forward voice (AudioEngine.update), at the owner's quieter level of 2026-12-21 ("lower the acceleration volume
// still"): about 10 dB under the v93 one at full throttle on a phone's speaker, less bright and less loud under load
const before = (s) => {
  const load = Math.min(1, Math.max(0, s.throttle));
  return {f: (s.rpm / 60) * 4, filterHz: 380 + s.rpm * 0.22 + load * 500, gain: 0.15 + load * 0.02 + (s.rpm / 8000) * 0.06, chop: s.limiter,
    turbo: load * Math.min(1, Math.max(0, (s.rpm - 2500) / 4000)) * 0.012};
};

test('forward: the engine sounds exactly as before at every rev and throttle', () => {
  for (const rpm of [1000, 2600, 4200, 6500, 8000, 8150]) for (const throttle of [0, 0.3, 1]) {
    const s = {rpm, throttle, limiter: rpm >= 8000}, a = engineVoice(s, 0), b = before(s);
    for (const k of ['f', 'filterHz', 'gain', 'turbo']) assert.ok(Math.abs(a[k] - b[k]) < 1e-9, `${k} at ${rpm} rpm, throttle ${throttle}: ${a[k]} vs ${b[k]}`);
    assert.equal(a.chop, b.chop); assert.equal(a.pops, true);
  }
});

test('reversing at full throttle into the limiter: lower, darker, quieter, no limiter buzz, turbo or pops', () => {
  const s = {rpm: 8000, throttle: 1, limiter: true}, fwd = engineVoice(s, 0), rev = engineVoice(s, 1);
  assert.ok(rev.f <= fwd.f * 0.6, `pitch ${rev.f.toFixed(0)} Hz vs ${fwd.f.toFixed(0)} Hz forward`);
  // (at most 1,200 Hz, tighter than the 1,800 before; its share of the forward voice was 0.3 when that voice was 2.5 times as bright)
  assert.ok(rev.filterHz <= 1200 && rev.filterHz <= fwd.filterHz * 0.5, `filter ${rev.filterHz.toFixed(0)} Hz vs ${fwd.filterHz.toFixed(0)} Hz forward`);
  assert.ok(rev.gain <= fwd.gain * 0.6, `gain ${rev.gain.toFixed(3)} vs ${fwd.gain.toFixed(3)} forward`);
  assert.equal(rev.chop, false); assert.equal(rev.turbo, 0); assert.equal(rev.pops, false);
  assert.ok(rev.glide >= 0.05, `pitch glide ${rev.glide} s`);
});

test('the blend into reverse never gets brighter or louder than forward, and every value moves one way', () => {
  for (const rpm of [1500, 4000, 8000]) {
    const s = {rpm, throttle: 1, limiter: rpm >= 8000};
    let prev = engineVoice(s, 0);
    for (let i = 1; i <= 20; i++) {
      const v = engineVoice(s, i / 20);
      for (const k of ['f', 'filterHz', 'gain', 'turbo']) assert.ok(v[k] <= prev[k] + 1e-9, `${k} rose at ${rpm} rpm, rev ${i / 20}`);
      prev = v;
    }
  }
});

test('idle in reverse stays at idle (nothing to soften)', () => {
  const v = engineVoice({rpm: 1000, throttle: 0, limiter: false}, 1);
  assert.equal(v.rpm, 1000); assert.ok(v.filterHz > 300, `idle filter ${v.filterHz}`);
});

test('a hard pull is not much louder than a cruise (owner, 2026-12-21: "lower the acceleration volume still")', () => {
  const cruise = engineVoice({rpm: 3000, throttle: 0.2, limiter: false}, 0), pull = engineVoice({rpm: 7800, throttle: 1, limiter: false}, 0);
  assert.ok(pull.gain <= cruise.gain * 1.35, `level: pull ${pull.gain.toFixed(3)}, cruise ${cruise.gain.toFixed(3)}`);
  assert.ok(pull.filterHz <= 2700, `brightness at full throttle ${pull.filterHz.toFixed(0)} Hz (6,476 Hz in v93)`);
});

// (owner, 2026-12-28: "make the acceleration noise quieter when ur going like 200mph") the noise that grew was the wind and the
// tyres, not the engine. To 100 mph they are as they always were; past it they still build, to 402 mph, but the wind is at least
// 9 dB and the tyres at least 5 dB under what they were at 200 mph, and neither is ever louder than it was
test('wind and tyres: as before to 100 mph, far quieter at 200, still building to 402', () => {
  const MPH = 2.236936, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), db = (a, b) => 20 * Math.log10(a / b);
  const wind = (v) => clamp(v / 90, 0, 1) ** 2 * 0.42 + 0.1848 * clamp((v - 90) / 89.7, 0, 1), tyres = (v) => clamp(v / 90, 0, 1) * 0.32;
  for (const [name, now, was, less] of [['wind', windLevel, wind, 9], ['tyres', tyreLevel, tyres, 5]]) {
    let prev = -1;
    for (let mph = 0; mph <= 440; mph += 2) {
      const v = mph / MPH, n = now(v);
      assert.ok(n <= was(v) + 1e-9, `${name}, ${mph} mph: ${n.toFixed(4)} against ${was(v).toFixed(4)} before`);
      if (mph < 100) assert.ok(Math.abs(n - was(v)) < 1e-9, `${name}, ${mph} mph: as it was`);
      if (mph <= 400) assert.ok(n > prev, `${name}, ${mph} mph: still building (${n.toFixed(4)} after ${prev.toFixed(4)})`);
      prev = n;
    }
    assert.ok(db(now(200 / MPH), was(200 / MPH)) <= -less, `${name} at 200 mph: ${db(now(200 / MPH), was(200 / MPH)).toFixed(1)} dB`);
  }
});
