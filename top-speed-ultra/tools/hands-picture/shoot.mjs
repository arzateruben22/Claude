// The game's own pictures of a driver's picture hands, from the seat: node tools/hands-picture/shoot.mjs <dist/top-speed-ultra.html> <work dir> <driver id> [what] [handed|before]
//   what: all (default) or a list like day-s,day-l35,night-s; `handed`: use <work dir>/<id>-picture.json (make.py's) in place of the built data, to look at a new cut without a build; `before`: the picture's hands left out, the hands as they were (files named <id>-before-...)
// writes <work dir>/<id>-<time>-<shot>.png (1920 x 1350), <id>-phone.png (393 x 852), and prints what the arms cost to draw
import fs from 'node:fs'; import { seat } from './rig.mjs';
const [game, out, id, what = 'all', handed] = process.argv.slice(2), want = (n) => what === 'all' || what.split(',').includes(n);
const data = handed === 'before' ? false : handed ? { [id]: JSON.parse(fs.readFileSync(`${out}/${id}-picture.json`, 'utf8')) } : null, tag = handed === 'before' ? 'before-' : '', LOCK = 35 * Math.PI / 180;
const { b, p, turn } = await seat(game, id, { handed: data });
const snap = async (n, ms = 1500) => { await p.waitForTimeout(ms); await p.screenshot({ path: `${out}/${id}-${tag}${n}.png` }); console.log('shot', n); };
const cost = () => p.evaluate(() => { const g = window.__game, a = g.car.arms.group; return a.children.filter((m) => m.isMesh).map((m) => [m.name, m.visible, Math.round((m.geometry.drawRange.count === Infinity ? m.geometry.index.count : Math.min(m.geometry.index.count, m.geometry.drawRange.count)) / 3), m.material.map ? m.material.map.image.width + 'x' + m.material.map.image.height : '']); });
// (a hand part of the way off the wheel, held there: the arms' own clock stopped)
const part = (pose, t) => p.evaluate(([pose, t]) => { const c = window.__game.car, a = c.arms; a.__set ??= a.setWheelAngle; a.setWheelAngle = a.__set; c.setPose(pose); if (t == null) return; a.__set(window.__F, 0); for (let i = 0; i < Math.round(t / 0.02); i++) a.__set(window.__F, 0.006); a.setWheelAngle = (r) => a.__set(r, 0); }, [pose, t]);
for (const time of ['day', 'sunset', 'night']) {
  if (!['s', 'l35', 'r35', 'knee', 'wave', 'turn1', 'turn2', 'watch', 'push1', 'push'].some((n) => want(`${time}-${n}`)) && !(time === 'day' && want('phone'))) continue;
  if (time !== 'day') { await p.evaluate((t) => window.__updateSettings({ time: t }), time); await p.waitForTimeout(14000); }
  await turn(0); if (want(`${time}-s`)) { await snap(`${time}-s`, 2500); if (time === 'day') console.log('cost on the wheel', JSON.stringify(await cost())); }
  if (want(`${time}-l35`)) { await turn(LOCK); await snap(`${time}-l35`); } if (want(`${time}-r35`)) { await turn(-LOCK); await snap(`${time}-r35`); } await turn(0);
  // (the right hand goes to the knee: a tenth and a quarter of the way, then there; the left waves)
  if (want(`${time}-turn1`)) { await part('knee', 0.05); await snap(`${time}-turn1`, 700); } if (want(`${time}-turn2`)) { await part('knee', 0.1); await snap(`${time}-turn2`, 700); }
  if (want(`${time}-knee`)) { await part('knee'); await snap(`${time}-knee`, 2500); console.log('cost, a hand off the wheel', JSON.stringify(await cost())); }
  if (want(`${time}-watch`)) { await part('watch'); await snap(`${time}-watch`, 2500); } if (want(`${time}-wave`)) { await part('wave'); await snap(`${time}-wave`, 2500); }
  // (an ability used: the right hand's push, a little of the way and all of it)
  if (want(`${time}-push1`)) { await part('wheel'); await p.waitForTimeout(1200); await part('push', 0.08); await snap(`${time}-push1`, 700); } if (want(`${time}-push`)) { await part('push'); await snap(`${time}-push`, 2500); }
  await part('wheel'); await p.waitForTimeout(1500);
  if (time === 'day' && want('phone')) { await p.setViewportSize({ width: 393, height: 852 }); await p.waitForTimeout(6000); await p.screenshot({ path: `${out}/${id}-phone.png` }); await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(3000); }
}
await b.close();
