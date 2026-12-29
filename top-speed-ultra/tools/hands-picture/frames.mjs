// The owner's proof frames of a driver's picture hands, at a phone's size, from the seat of the built game:
//   node tools/hands-picture/frames.mjs <dist/top-speed-ultra.html> <out dir> <driver id> <frames> [car] [body] [handed <work dir> | before]
//   frames: a list like day-rest,day-l35,day-r35,day-push,sunset-rest,night-rest,night-push   (l35: the wheel 35 degrees left; any number)
//   car: rossini-gt (default), rossini-scarlatta (the Rovente's own rim); body: oc_vespera (the thin rim), oc_halo (the open grips)
// writes <out dir>/<id>[-car][-body]-<frame>.png, 390 x 844 at twice that many pixels
import fs from 'node:fs'; import { seat } from './rig.mjs';
const [game, out, id, what, car = '', body = '', mode, work] = process.argv.slice(2), tag = [id, car && car !== 'rossini-gt' ? car.replace('rossini-', '') : '', body.replace('oc_', '')].filter(Boolean).join('-');
const data = mode === 'before' ? false : mode === 'handed' ? { [id]: JSON.parse(fs.readFileSync(`${work}/${id}-picture.json`, 'utf8')) } : null;
fs.mkdirSync(out, { recursive: true });
const { b, p, turn, settle } = await seat(game, id, { handed: data, quality: process.env.HANDS_QUALITY ?? 'high', car: car === 'rossini-gt' ? '' : car, body, viewport: { width: 390, height: 844 }, scale: 2 });
const pose = (name) => p.evaluate((n) => window.__game.car.setPose(n), name);
let now = 'day';
for (const f of what.split(',')) {
  const [time, shot] = f.split('-');
  if (time !== now) { // (the sky eases to a new time over game seconds, and a software renderer draws few frames in a real one: the game is run on until the sun has stopped changing)
    await p.evaluate((t) => window.__updateSettings({ time: t }), time); now = time;
    const sun = () => p.evaluate(() => { let s = null; window.__game.scene.traverse((o) => { if (o.isDirectionalLight && !s) s = [o.intensity, o.color.r, o.color.g, o.color.b]; }); return s; });
    for (let i = 0, was = null; i < 30; i++) { await p.evaluate(() => { const g = window.__game; g.fastForward(1.5, {}, 30); g.phys.vx = 28; }); await p.waitForTimeout(700); const s = await sun(); if (was && s.every((v, j) => Math.abs(v - was[j]) < 2e-3)) break; was = s; }
    console.log(time, 'sun', (await sun()).map((v) => +v.toFixed(3)).join(' ')); await p.waitForTimeout(2500); await settle(); }
  const m = shot.match(/^([lr])(\d+)$/);
  await pose(shot === 'push' ? 'push' : shot === 'wave' ? 'wave' : shot === 'knee' ? 'knee' : shot === 'watch' ? 'watch' : 'wheel'); await turn(m ? (m[1] === 'l' ? 1 : -1) * +m[2] * Math.PI / 180 : 0);
  await p.waitForTimeout(shot === 'rest' ? 1500 : 2600); await p.screenshot({ path: `${out}/${tag}-${f}.png` }); console.log('shot', `${tag}-${f}`);
  await pose('wheel'); await turn(0); await p.waitForTimeout(900);
}
await b.close();
