// Pursuit's music holds no more than is heard (owner, 2026-12-29: "it looked like it crashed after 5-7 minutes"): the chase's two songs go once a
// heat song is all the way in, come back when it is over, and a retry always has music.   node tests/score-memory.mjs
import { chromium } from 'playwright'; import { build } from 'esbuild'; import { dirname, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const js = (await build({ stdin: { resolveDir: root, loader: 'ts', contents: `import { Score } from './src/game/audio/Score'; (window as any).Score = Score;` }, bundle: true, write: false, format: 'iife', logLevel: 'error', loader: { '.m4a': 'empty', '.mp3': 'empty' } })).outputFiles[0].text;
const args = ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'], b = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' })), p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('about:blank'); await p.addScriptTag({ content: js });
const r = await p.evaluate(async () => {
  const ctx = new AudioContext(), bus = ctx.createGain(), an = ctx.createAnalyser(); bus.connect(an); an.connect(ctx.destination); await ctx.resume(); const out = [], ok = (t, c, d = '') => out.push([!!c, t, String(d)]);
  const S = new window.Score({ context: ctx, scoreBus: bus }); let made = 0; S.vol = 0.5; S.fake = (c, i) => { made++; const x = c.createBuffer(2, 64000, 32000); for (let k = 0; k < 2; k++) { const d = x.getChannelData(k); for (let n = 0; n < d.length; n++) d[n] = 0.4 * Math.sin(n * (0.03 + i * 0.02)); } return x; };
  const held = () => S.bufs.concat(S.hotBufs).filter(Boolean).length, wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), level = () => { const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length); };
  const run = async (s, each) => { let quiet = 9; for (let t = 0; t < s; t += 0.05) { each?.(); S.update(0.05); await wait(0.05); quiet = Math.min(quiet, level()); } return quiet; };
  S.play(); await wait(0.3); await run(1); ok('the chase plays its two songs', S.state === 'playing' && held() === 2 && level() > 0.02, `${held()} held`);
  const five = () => { S.prepareHot(0); S.setHot(true, 0); }, q5 = await run(1.2, five); ok('Heat 5: its song alone is held, and it never goes silent', held() === 1 && S.srcs.length === 1 && q5 > 0.02, `${held()} held, quietest ${q5.toFixed(3)}`);
  const qb = await run(3, () => S.setHot(false)); ok('the heat drops: the two are back, never silent', held() === 3 && !S.hotSrc && S.gains.length === 2 && qb > 0.02, `${held()} held, quietest ${qb.toFixed(3)}`);
  await run(1, five); await run(0.15, () => S.setHot(false)); const qf = await run(1, five); ok('off and on again at once: still one song', held() === 1 && qf > 0.02, `${held()} held, quietest ${qf.toFixed(3)}`);
  S.setHot(false); S.update(0.02); while (S.job) await wait(0.01); await run(0.3, five); ok('on again just as the two are back: they go again', held() === 1 && S.srcs.length === 1, `${held()} held`);
  S.prepareHot(1); await wait(0.2); const six = () => { S.prepareHot(0); S.prepareHot(1); S.setHot(true, 1); }, was = made, q6 = await run(1.5, six); ok('Unstoppable Heat: its song alone, decoded once', held() === 1 && S.hotIs === 1 && S.srcs.length === 1 && made === was && q6 > 0.02, `${held()} held, ${made - was} decoded again, quietest ${q6.toFixed(3)}`);
  S.stop(0.2); await wait(0.6); ok('the run is over: silence, nothing held', level() < 0.001 && held() === 0 && S.state === 'off', `${held()} held, ${S.state}`);
  S.prepare(); S.play(); await wait(0.3); await run(1); ok('run it back: the music is there', S.state === 'playing' && held() === 2 && level() > 0.02, S.state);
  await run(1, five); S.setHot(false); S.update(0.05); S.stop(0); S.play(); await wait(0.4); await run(1); ok('a retry while the two are still loading: the music is there', S.state === 'playing' && held() >= 2 && level() > 0.02, S.state);
  await run(1, five); S.setHot(false); S.update(0.05); S.free(); S.play(); await wait(0.5); await run(1); ok('and after the menu: the music is there', S.state === 'playing' && level() > 0.02, S.state);
  return out;
});
await b.close(); let bad = errs.length; for (const [c, t, d] of r) { console.log(`${c ? 'PASS' : 'FAIL'}  ${t}: ${d}`); if (!c) bad++; } if (errs.length) console.log(errs.join('\n')); console.log(`${r.filter((x) => x[0]).length}/${r.length} passed`); process.exit(bad ? 1 : 0);
