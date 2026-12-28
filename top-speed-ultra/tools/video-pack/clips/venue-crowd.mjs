// node clips/venue-crowd.mjs: a Saturday night inside Vega & Vinnie's, from your own eyes: past the pool tables, two guests end their
// game, walk back to their table and sit down, then on to the bar and its screens. A script holds the walking key and turns the head.
import { open, footUp, record, wallet } from '../lib.mjs';
import { quickDraft, noDraw } from './people-cam.mjs';
export const seconds = 14, A = 12, B = 13;                       // (Henry and Luis: their places are two stools of the table by the pool tables)
// legs in the bar's own metres (u along the room, v across it): walk to a point, or stand; the eyes on `look`
const LEGS = [
  { to: [15.9, 9.6], follow: 12, h: 1.2 },
  { hold: 2, follow: 12, h: 1.2 },
  { to: [22.7, 9.7], look: [29.7, 9.5], h: 1.75 },
  { hold: 9, look: [29.7, 9.2], h: 1.8 },
];
const STOP = 0.6, TRY = +(process.env.TRY ?? 0), SCOUT = !!process.env.SCOUT;      // SCOUT=1: the same clip played without a picture, to see who sits down when
const { browser, page, errors } = await open(undefined, { query: '?venue=stoppage', seed: 7, seconds: seconds + 4, settings: { owner: false, time: 'night', density: 'moderate' }, store: { ...await wallet(), 'sportsbar.hints': 'off', 'sportsbar.seen': '1' } });
await footUp(page); await page.evaluate(() => window.__det());
// (the long waits aren't drawn; the bar's own guard against a black picture must not take that for a fault and leave Ultra)
await page.evaluate(() => { const P = WebGL2RenderingContext.prototype, R = P.readPixels, B = P.getBufferSubData; P.readPixels = function (...a) { if (!window.__skip) { window.__blind = false; return R.apply(this, a); } window.__blind = true; a[6]?.fill?.(a[6] instanceof Uint16Array ? 14000 : 100); }; P.getBufferSubData = function (...a) { if (!window.__skip && !window.__blind) return B.apply(this, a); a[2]?.fill?.(100); }; });
await noDraw(page, true);
const wait = (s) => page.evaluate(async (s) => { for (let i = 0; i < s * 20; i++) { await window.__tick(50); if (i % 20 === 0 && document.getElementById('talkPanel')?.classList.contains('on')) window.__onfoot.reply?.(0); } }, s);
await page.evaluate(([u, v]) => {
  const o = window.__onfoot, f = o.frame(); o.hint?.(false); o.setClock('Sat', 21); o.view('first');
  window.G = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.go(...window.G(u, v));
  const key = (t) => dispatchEvent(new KeyboardEvent(t, { code: 'KeyW', key: 'w', bubbles: true })), W = window.__w = { i: 0, wait: 0, down: false, yaw: null, pitch: -4, vy: 0, vp: 0, log: [] };
  W.aim = (p, L) => { const n = L.follow && o.npcs().find((q) => q.id === L.follow), [x, z] = window.G(...(n ? [n.u + 0.4, n.v] : L.look)), d = Math.hypot(x - p.x, z - p.z); return [Math.atan2(x - p.x, z - p.z) * 57.29578, Math.atan2(L.h - 1.62, d) * 57.29578]; };
  // the feet go to the leg's point while the head looks where it likes: the walking key turned into the way asked for
  W.step = (legs, dt = 1 / 60) => {
    const p = o.pos(); let L = legs[Math.min(W.i, legs.length - 1)]; W.wait += dt;
    if (L.to ? Math.hypot(L.to[0] - p.u, L.to[1] - p.v) < 0.35 : W.wait > L.hold) { W.log.push([W.i, p.u, p.v]); W.i++; W.wait = 0; L = legs[Math.min(W.i, legs.length - 1)]; }
    const [ty, tp] = W.aim(p, L); if (W.yaw == null) { W.yaw = ty; W.pitch = tp; }
    const w = 2.1, e = ((ty - W.yaw + 540) % 360) - 180; W.vy += (w * w * e - 2 * w * W.vy) * dt; W.yaw += W.vy * dt; W.vp += (w * w * (tp - W.pitch) - 2 * w * W.vp) * dt; W.pitch += W.vp * dt; o.look(W.yaw, W.pitch);
    let keys = []; if (L.to) { const [x, z] = window.G(...L.to), a = (((Math.atan2(x - p.x, z - p.z) * 57.29578 - W.yaw + 540) % 360) - 180); if (Math.abs(a) < 67.5) keys.push('KeyW'); if (a > 22.5 && a < 157.5) keys.push('KeyA'); if (a < -22.5 && a > -157.5) keys.push('KeyD'); }
    W.held ??= new Set(); for (const c of ['KeyW', 'KeyA', 'KeyD']) { const on = keys.includes(c); if (on !== W.held.has(c)) { dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, key: c.slice(3).toLowerCase(), bubbles: true })); on ? W.held.add(c) : W.held.delete(c); } }
    const l = W.log; W.log = []; return l;
  };
}, [7.4, 9.9]);
await page.evaluate(() => window.__onfoot.go(...window.G(12.6, 9))); await wait(3); await page.evaluate(() => window.__onfoot.go(...window.G(7.4, 9.9))); await wait(3);      // (the passport's stamp for the games comes and goes before the picture starts)
console.log('match', JSON.stringify(await page.evaluate(([a, b]) => { const o = window.__onfoot; o.stopMatch('pool-1'); return o.npcMatch('pool-1', a, b); }, [A, B])));
await wait(20 + TRY * 1.5);
const see = () => page.evaluate((ids) => { const o = window.__onfoot, p = o.pos(); return JSON.stringify({ you: [p.u, p.v], them: o.npcs().filter((n) => ids.includes(n.id)).map((n) => [n.name, n.u, n.v, n.action, n.slot]), games: o.matches().map((m) => m.spot), talk: document.getElementById('talkPanel')?.classList.contains('on') }); }, [A, B, 27, 37]);
console.log(await see());
await page.evaluate(([u, v]) => window.__onfoot.go(...window.G(u, v)), [7.4, 9.9]); const warmStep = (p) => p.evaluate((q) => { window.__w.step([{ ...q, to: null, hold: 99 }]); window.__w.wait = 0; }, LEGS[0]);
const step = async (p, f) => {
  if (!SCOUT) await quickDraft(p, f);
  if (process.env.PEEK && f % 60 === 4) { await p.screenshot({ path: `${process.env.PEEK}/peek-${f}.jpg`, type: 'jpeg', quality: 80 }); console.log('look', await p.evaluate(() => window.__onfoot.settings().quality)); }
  if (f === Math.round(STOP * 60)) console.log('the game ends', await p.evaluate(() => { const o = window.__onfoot; o.setNpcNeeds({ fun: 95, social: 95, thirst: 95, hunger: 95, energy: 15 }, 1); return o.stopMatch('pool-1'); }));      // everyone has had their fun and is a little tired
  const l = await p.evaluate((q) => window.__w.step(q), LEGS); for (const a of l) console.log('  leg', JSON.stringify(a), (f / 60).toFixed(2)); if (f % 60 === 0) console.log((f / 60).toFixed(0), await see());
};
if (SCOUT) { for (let i = 0; i < 30; i++) { await warmStep(page); await page.evaluate(() => window.__tick(1000 / 60)); } for (let f = 0; f < seconds * 60; f++) { await step(page, f); await page.evaluate(() => window.__tick(1000 / 60)); } }
else { await noDraw(page, false); await record(page, { name: 'venue-crowd', seconds, warm: 30, warmStep, step }); }
console.log('look', await page.evaluate(() => window.__onfoot.settings().quality));
console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
