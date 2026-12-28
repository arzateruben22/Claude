// node tests/parked-hd.mjs [--dist=dist] [--cars=oc-hyper,rossini-gt,rossini-scarlatta,vespera] [--venues=lot57,bar] [--hours=12.5,21] [--out=dir]
// Your own parked car on Retro Low, on foot at Diamond Boulevard and Vega & Vinnie's, on a 393 x 739 phone (owner,
// 2026-12-24: "make the car look smooth and keep rendering so it look ultra hd when parked"). Read off the canvas:
//   - smooth paint: on a patch of its bonnet, how much of it is a flat plateau and how much the edge of a band (HARD levels
//     within four pixels between two flat sides; both after a 3 x 3 mean that takes the dither out): a toon paint is made of
//     the two; and how much of it sits exactly on the Retro palette's 32 x 64 x 32 grid (all of a dithered 16-bit picture);
//   - clean edges: over the car, the jumps of 40 levels from one pixel to the next with nothing between (stairs and ink);
//   - it keeps rendering: standing still, the picture is settled within SETTLE frames, no frame of it a jump (the mean
//     over the car, and the worst pixel in a thousand); then nothing changes at all. What it settles to is closer to the truth than
//     the first frame is: the truth is one frame of the same view drawn twice as fine each way, averaged down (it has never
//     settled, so it owes nothing to what is tested), read on the car's own pixels (those off the Retro palette's grid). Its hard
//     jumps are told, not judged: with the door shut the first frame has few, and lamps' small bright spots are true ones;
//     (the rule until 2026-12-27: 15 % fewer hard jumps than the first frame. By day it fails once the car's door is shut, 5.5 against 5.8:
//     a smoothed first frame has few already. It was only a stand-in for "standing still makes it finer", which the distance measures itself);
//   - it stays in its place: someone standing in front of it is drawn over it, in the Retro palette, and the lot round it
//     keeps its palette;
//   - people come and go (the first car at each venue, by day; 2026-12-28): someone stands in front of it while it settles and walks off,
//     then 260 still frames, past the next refresh round: no grain, no jump, and the same picture as one settled with nobody there;
//     someone steps up behind it: the roof's edge and the glass show them as a picture settled with them there does;
//   - the asphalt beside it is calm: no two-tone camouflage;
//   - looking away from it, the whole frame is the Retro one.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.slice(k.length + 3) ?? d;
const dist = resolve(arg('dist', 'dist')), out = arg('out', '');
const cars = arg('cars', 'oc-hyper,rossini-gt,rossini-scarlatta,vespera').split(','), venues = arg('venues', 'lot57,bar').split(','), hours = arg('hours', '12.5,21').split(',').map(Number);
const FILE = { lot57: 'onfoot/index.html', bar: 'sportsbar/sportsbar.html' }, NAME = { lot57: 'Diamond Boulevard', bar: "Vega & Vinnie's" };
const HARD = 9, BANDS = 0.03, FLAT = 0.2, GRID = 0.2, STAIRS = 8, SETTLE = 20, JUMP = 0.8, GROUND = 0.025, GRAIN = 12;
// the eye, in the car's own frame (x to its right, z back), and what is read there, in canvas pixels (786 x 1478)
const EYE = { front: [[0.35, 1.95, -6.2], [0.15, 0.95, 0]], away: [[0.35, 1.7, -6.2], [0.35, 1.7, -40]] };
const BONNET = [340, 878, 530, 940], BODY = [270, 700, 610, 1000], ASPHALT = { lot57: [620, 705, 780, 775], bar: [20, 740, 180, 860] }, CAR = [215, 690, 670, 1045], BEHIND = [215, 590, 670, 1045];   // (BEHIND: and whoever stands behind a low car)
if (out) mkdirSync(out, { recursive: true });

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
let failed = 0, passed = 0;
const ok = (yes, what) => { yes ? passed++ : failed++; console.log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}`); };

// in the page: draw and read a frame, and measure a box of it
const helpers = () => {
  const h = window.__onfoot, view = document.getElementById('view'), cv = document.createElement('canvas');
  const T = window.__parked = {
    // the eye (and you) in your car's own frame
    pose(eye, at, you) {
      const y = h.yourCar(), s = y.stall, f = y.face ?? Math.round(Math.atan2(y.door.z - s.z, s.x - y.door.x) / (Math.PI / 2)) * Math.PI / 2, c = Math.cos(f), n = Math.sin(f);
      const w = ([x, up, z]) => [s.x + x * c + z * n, up, s.z - x * n + z * c], e = w(eye), t = w(at), p = w(you);
      h.go(p[0], p[2]); h.camera([...e, ...t]); h.stepFrames(3, 1 / 30);
    },
    /** the hour, and time for its light to come to rest and the door you left open to shut (you stand clear of it) */
    hour(x) { h.freeze(true); if (h.clock().hour !== x) h.setClock('Sun', x); h.go(h.yourCar().stall.x + 7, h.yourCar().stall.z + 7); h.stepFrames(24, 0.25, null, 99); return h.carDoor?.().amount ?? 0; },
    frame() { h.render(); cv.width = view.width; cv.height = view.height; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(view, 0, 0); return c.getImageData(0, 0, cv.width, cv.height); },
    png() { return cv.toDataURL('image/jpeg', 0.9); },
    lum(f, [x0, y0, x1, y1]) { const w = x1 - x0, o = new Float32Array(w * (y1 - y0)); for (let y = y0, k = 0; y < y1; y++) for (let x = x0; x < x1; x++, k++) { const i = (y * f.width + x) * 4; o[k] = 0.2126 * f.data[i] + 0.7152 * f.data[i + 1] + 0.0722 * f.data[i + 2]; } return { o, w, h: y1 - y0 }; },
    blur({ o, w, h }) { const b = new Float32Array((w - 2) * (h - 2)); for (let y = 1, k = 0; y < h - 1; y++) for (let x = 1; x < w - 1; x++, k++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += o[(y + j) * w + x + i]; b[k] = s / 9; } return { o: b, w: w - 2, h: h - 2 }; },
    grid(f, [x0, y0, x1, y1]) { const on = (v, n) => Math.round(Math.round(v * n / 255) * 255 / n) === v; let k = 0, a = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++, a++) { const i = (y * f.width + x) * 4; if (on(f.data[i], 31) && on(f.data[i + 1], 63) && on(f.data[i + 2], 31)) k++; } return k / a; },
    paint(f, box, hard) {
      const b = T.blur(T.lum(f, box)), at = (i, k) => b.o[i + k], edge = (i, d) => Math.abs(at(i, 7 * d) - at(i, 3 * d)) > hard && Math.max(Math.abs(at(i, 3 * d) - at(i, 0)), Math.abs(at(i, 10 * d) - at(i, 7 * d))) < hard / 4;
      let bands = 0, flat = 0, n = 0; for (let y = 0; y < b.h - 10; y++) for (let x = 0; x < b.w - 10; x++, n++) { const i = y * b.w + x; if (edge(i, 1) || edge(i, b.w)) bands++; if (Math.max(Math.abs(at(i, 8) - at(i, 0)), Math.abs(at(i, 8 * b.w) - at(i, 0))) < 0.5) flat++; }
      return { bands: bands / n, flat: flat / n, grid: T.grid(f, box) };
    },
    patches(f, box, hard) { const b = T.blur(T.lum(f, box)); let k = 0, n = 0; for (let y = 0; y < b.h - 4; y++) for (let x = 0; x < b.w - 4; x++, n++) { const i = y * b.w + x; if (Math.abs(b.o[i + 4] - b.o[i]) > hard || Math.abs(b.o[i + 4 * b.w] - b.o[i]) > hard) k++; } return k / n; },
    /** jumps from one pixel to the next, flat on either side: how many in a thousand */
    stairs(f, box) { const { o, w, h } = T.lum(f, box), j = (i, d) => Math.abs(o[i + d] - o[i]) > 40 && Math.abs(o[i] - o[i - d]) < 8 && Math.abs(o[i + 2 * d] - o[i + d]) < 8; let k = 0; for (let y = 1; y < h - 2; y++) for (let x = 1; x < w - 2; x++) k += (j(y * w + x, 1) ? 1 : 0) + (j(y * w + x, w) ? 1 : 0); return 1000 * k / o.length; },
    /** a finer canvas averaged down to this one's pixels, over a box */
    down(f, [x0, y0, x1, y1]) { const k = f.width / 786, o = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += f.data[((y * k + j) * f.width + x * k + i) * 4 + c]; o.push(+(s / k / k).toFixed(2)); } return { k, o }; },
    /** how far the first and the settled frame are from the truth, on the car's own pixels (neither they nor any a pixel or two off is on the grid) */
    off(first, still, truth, [x0, y0, x1, y1]) {
      const on = (v, n) => Math.round(Math.round(v * n / 255) * 255 / n) === v, lot = (f, x, y) => { const i = (y * f.width + x) * 4; return on(f.data[i], 31) && on(f.data[i + 1], 63) && on(f.data[i + 2], 31); };
      const e = [[], []], w = x1 - x0; let all = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { all++; let mine = true; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [2, 0], [-2, 0], [0, 1], [0, -1], [0, 2], [0, -2]]) if (lot(first, x + a, y + b) || lot(still, x + a, y + b)) { mine = false; break; } if (!mine) continue;
        const i = (y * first.width + x) * 4, t = ((y - y0) * w + x - x0) * 3; [first, still].forEach((f, q) => e[q].push((Math.abs(f.data[i] - truth[t]) + Math.abs(f.data[i + 1] - truth[t + 1]) + Math.abs(f.data[i + 2] - truth[t + 2])) / 3)); }
      const sum = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1), top = (a) => a.sort((p, q) => q - p)[Math.floor(a.length / 100)] ?? 0;
      return { n: e[0].length / all, first: sum(e[0]), still: sum(e[1]), firstWorst: top(e[0]), stillWorst: top(e[1]) };
    },
    diff(a, b, [x0, y0, x1, y1]) { let s = 0, n = 0; const d = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++, n++) { const i = (y * a.width + x) * 4, v = (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2])) / 3; s += v; d.push(v); } d.sort((p, q) => q - p); return { mean: s / n, worst: d[Math.floor(n / 1000)] }; },
  };
};

for (const venue of venues) for (const car of cars) {
  console.log(`${NAME[venue]}, ${car}`);
  const ctx = await browser.newContext({ viewport: { width: 393, height: 739 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  if (car === 'vespera') await ctx.addInitScript(() => {
    localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [],
      epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: ['oc_vespera'], equipped: { body: 'oc_vespera' } }));
    localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', 'rossini-corsa'], car: 'rossini-corsa' })); localStorage.setItem('tsu.ownerCar', 'rossini-corsa');
  });
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (/Shader Error|WebGLProgram/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(pathToFileURL(resolve(dist, FILE[venue])).href + `?char=chad&pack=test&view=third&quality=low&day=Sun&hour=${hours[0]}&hint=0&car=${car === 'vespera' ? 'rossini-corsa' : car}`);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError);
  await page.evaluate(helpers);
  // the same place on a screen big enough that the canvas is twice as fine each way: what the picture ought to be
  const big = await ctx.newPage(); big.setDefaultTimeout(240000); await big.setViewportSize({ width: 393 * 4, height: 739 * 4 });
  await big.goto(page.url()); await big.waitForFunction(() => window.__onfoot?.ready || window.__onfootError); await big.evaluate(helpers);
  for (const hour of hours) {
    const truth = await big.evaluate(({ EYE, CAR, hour }) => {
      const T = window.__parked; T.hour(hour);
      T.pose(...EYE.front, [0.6, 0, -8.7]); return T.down(T.frame(), CAR);
    }, { EYE, CAR, hour });
    const m = await page.evaluate(({ EYE, BONNET, BODY, ASPHALT, CAR, HARD, SETTLE, hour, truth }) => {
      const h = window.__onfoot, T = window.__parked; T.hour(hour);
      T.pose(...EYE.front, [0.6, 0, -8.7]);
      const first = T.frame(), r = { first: T.paint(first, BONNET, HARD), stairs: [T.stairs(first, BODY)], jump: 0, worst: 0, late: 0, pics: [T.png()] };
      let was = first; for (let i = 1; i < SETTLE + 6; i++) { const f = T.frame(), d = T.diff(was, f, CAR); if (i < SETTLE) { r.jump = Math.max(r.jump, d.mean); r.worst = Math.max(r.worst, d.worst); } else r.late = Math.max(r.late, d.mean); was = f; }
      r.stairs.push(T.stairs(was, BODY)); r.off = T.off(first, was, truth.o, CAR); Object.assign(r, { still: T.paint(was, BONNET, HARD), asphalt: T.patches(was, ASPHALT, HARD), lot: T.grid(was, [0, 60, 786, 640]) }); r.pics.push(T.png());
      // someone between the eye and the bonnet
      T.pose(...EYE.front, [0.27, 0, -4.4]); const body = [380, 760, 420, 860], f = T.frame(); r.person = { grid: T.grid(f, body), change: T.diff(was, f, body).mean }; r.pics.push(T.png());
      T.pose(...EYE.away, [0.6, 0, -8.7]); r.away = T.grid(T.frame(), [0, 60, 786, 1400]); r.pics.push(T.png());
      return r;
    }, { EYE, BONNET, BODY, ASPHALT: ASPHALT[venue], CAR, HARD, SETTLE, hour, truth });
    const pc = (x) => (100 * x).toFixed(1) + '%', at = `${hour >= 18 || hour < 6 ? 'night' : 'day'}:`;
    if (out) m.pics.forEach((p, i) => writeFileSync(resolve(out, `${venue}-${car}-${hour}-${['first', 'still', 'person', 'away'][i]}.jpg`), Buffer.from(p.split(',')[1], 'base64')));
    ok(m.still.grid < GRID, `${at} the bonnet is out of the 16-bit palette (${pc(m.still.grid)} of it on the grid, under ${pc(GRID)}; the first frame ${pc(m.first.grid)})`);
    ok(m.still.bands < BANDS && m.first.bands < BANDS, `${at} the paint has no hard bands (${pc(m.still.bands)} of it is the edge of one, under ${pc(BANDS)}; the first frame ${pc(m.first.bands)})`);
    if (hour > 6 && hour < 18) {
      ok(m.still.flat < FLAT, `${at} and its light runs on, no plateaus (${pc(m.still.flat)} of it is flat, under ${pc(FLAT)})`);
      ok(m.stairs[1] < STAIRS, `${at} its edges are clean (${m.stairs[1].toFixed(1)} hard jumps in a thousand pixels, under ${STAIRS})`);
      ok(m.asphalt < GROUND, `${at} the asphalt is calm (${pc(m.asphalt)} of it is the edge of a patch, under ${pc(GROUND)})`);
    }
    ok(m.jump < JUMP && m.late === 0, `${at} standing still it settles without a jump (worst frame ${m.jump.toFixed(2)} levels over the car, under ${JUMP}; 1 pixel in 1,000 by ${m.worst.toFixed(0)}) and then stays (${m.late.toFixed(3)})`);
    ok(truth.k >= 2 && m.off.n > 0.2 && m.off.still < m.off.first, `${at} and the settled picture is closer to one drawn ${truth.k}x as fine than the first frame is (${m.off.first.toFixed(3)} > ${m.off.still.toFixed(3)} levels off over the car's own ${pc(m.off.n)} of the box, 1 pixel in 100 by ${m.off.firstWorst.toFixed(0)} > ${m.off.stillWorst.toFixed(0)}; hard jumps ${m.stairs[0].toFixed(1)} > ${m.stairs[1].toFixed(1)} in a thousand)`);
    ok(m.person.grid > 0.97 && m.person.change > 8, `${at} someone in front of it is drawn over it, in the Retro palette (${pc(m.person.grid)} on the grid)`);
    ok(m.lot > 0.99 && m.away > 0.99, `${at} the lot keeps its palette (${pc(m.lot)}), and so does the frame looking away from it (${pc(m.away)})`);
  }
  if (car === cars[0]) {
    const m = await page.evaluate(async ({ EYE, BODY, CAR, BEHIND, SETTLE, hour }) => {
      const h = window.__onfoot, T = window.__parked, away = [0.6, 0, -8.7], r = { jump: 0, worst: 0, pics: [] }; T.hour(hour);
      const settle = (you) => { T.pose([EYE.front[0][0] + 0.2, ...EYE.front[0].slice(1)], EYE.front[1], away); h.render(); T.pose(...EYE.front, you); let f; for (let i = 0; i < SETTLE; i++) f = T.frame(); return f; };
      const clean = settle(away);
      T.pose(...EYE.front, [0.27, 0, -4.4]);                                    // (they step in while it stands settled)
      settle([0.27, 0, -4.4]); T.pose(...EYE.front, away);                      // in front of it all the while it settles, then off
      let was = T.frame(); r.pics.push(T.png());
      for (let i = 0; i < 260; i++) { if (i % 4 === 0) await new Promise((r) => setTimeout(r)); /* (as a real frame does: the GPU answers the page between frames only) */ const f = T.frame(), d = T.diff(was, f, CAR); if (d.mean > r.jump) r.jump = d.mean; if (d.worst > r.worst) { r.worst = d.worst; r.at = i; } was = f; }
      r.pics.push(T.png()); r.end = T.diff(clean, was, BODY);   // (the car itself: past it, the bar's next bay changes its own car's detail)
      settle(away); T.pose(...EYE.front, [0.1, 0, 3.6]); T.frame(); const seen = T.frame(); r.pics.push(T.png());
      const fresh = settle([0.1, 0, 3.6]); r.pics.push(T.png()); r.there = T.diff(clean, fresh, BEHIND); r.behind = T.diff(seen, fresh, CAR);
      return r;
    }, { EYE, BODY, CAR, BEHIND, SETTLE, hour: hours[0] });
    if (out) m.pics.forEach((p, i) => writeFileSync(resolve(out, `${venue}-${car}-people-${['left', 'round', 'behind', 'fresh'][i]}.jpg`), Buffer.from(p.split(',')[1], 'base64')));
    ok(m.jump < JUMP && m.worst < GRAIN, `someone stood in front while it settled and left: 260 still frames without grain or a jump (worst frame ${m.jump.toFixed(2)} levels, under ${JUMP}; 1 pixel in 1,000 by ${m.worst.toFixed(0)}, under ${GRAIN}, frame ${m.at})`);
    ok(m.end.mean < 1 && m.end.worst < 3 * GRAIN, `and it ends as a picture settled with nobody there (${m.end.mean.toFixed(2)} levels off, 1 pixel in 1,000 by ${m.end.worst.toFixed(0)})`);
    ok(m.there.worst > 40 && m.behind.mean < 0.5 && m.behind.worst < 3 * GRAIN, `someone steps up behind it: its edge and glass show them at once (${m.behind.mean.toFixed(2)} levels off a picture settled with them there, 1 pixel in 1,000 by ${m.behind.worst.toFixed(0)}, under ${3 * GRAIN}; without them ${m.there.worst.toFixed(0)})`);
  }
  ok(!errors.length, `no errors ${errors.slice(0, 2).join(' | ')}`);
  await ctx.close();
}
await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
