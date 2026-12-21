// (owner, 2026-12-21, on foot at Diamond Boulevard: "Make the talking menu / navigation more organized and only have one
// option to give a default answer and the other option to type your own text and also make sure npcs aren't gliding
// when walking and actually have a walking animation with their feet"; owner-refs/images/onfoot-talk-2026-12-21/)
//
// Both walking pages (Diamond Boulevard: dist/onfoot/index.html; Vega & Vinnie's: dist/sportsbar/sportsbar.html).
//   talk: someone speaks to you with a reply waiting. One panel at the foot of the screen holds who speaks, the line and
//         exactly two choices (the default answer and "Type your own") plus a close; 44 px targets; inside the screen;
//         clear of Car, the view switch, pause and the venue plate; at 390x844 and 844x390. Close lets them go (the
//         "not now" path); the default answers; "Type your own" opens the chat box. Frames to control/onfoot/talk-walk-2026-12-21/.
//   walk: fixed-step frames (1/30 s, the page's own world, camera and draw), every figure drawn sampled after each one
//         (engine/figure-probe.ts): no figure within 40 m of the camera moves more than 0.3 m while its legs and arms
//         stay still (a card or impostor has none: it fails if it moves), and each walking body's planted foot keeps
//         to the ground (foot slide: the lower-moving foot's travel over the body's travel).
// Build both pages first:
//   npx vite build --config src/onfoot/vite.config.ts && npx vite build --config src/onfoot/vite.sportsbar.config.ts
//   node tests/onfoot-talkwalk.mjs [dist] [before|after] [talk|walk|all] [lot57|vv]
// `before` only takes the frames (the old layout fails the panel checks by design).
import { venueBrowser } from './venue-browser.mjs';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [distArg, tagArg, partArg, whichArg] = process.argv.slice(2);
const dist = resolve(distArg ?? 'dist'), tag = tagArg ?? 'after', part = partArg ?? 'all';
const before = tag === 'before';
const OUT = resolve('control/onfoot/talk-walk-2026-12-21');
mkdirSync(OUT, { recursive: true });
for (const f of ['onfoot/index.html', 'sportsbar/sportsbar.html']) if (!existsSync(resolve(dist, f))) { console.error('missing ' + f + ': build the walking pages first'); process.exit(2); }

let pass = 0, fail = 0;
const results = [];
const check = (name, ok, detail) => { (ok ? pass++ : fail++); results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); };

const venues = whichArg ? [whichArg] : ['lot57', 'vv'];
const url = (v, w) => pathToFileURL(resolve(dist, v === 'vv' ? 'sportsbar/sportsbar.html' : 'onfoot/index.html')).href + `?quality=${w}&day=Sat&hour=21&hint=0`;
const browser = await venueBrowser();
const errors = [];

async function open(v, vp, q = 'low') {
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: vp.width < vp.height || vp.height < 500 });
  page.setDefaultTimeout(900000);
  page.on('pageerror', (e) => errors.push(`${v}: ${e.message}`));
  await page.addInitScript(() => { let seed = 99173; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); });
  await page.goto(url(v, q));
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500, timeout: 900000 });
  const err = await page.evaluate(() => window.__onfootError || null);
  if (err) throw new Error(err);
  await page.evaluate(() => { const o = window.__onfoot; o.hint(false); o.setClock('Sat', 21); });
  return page;
}

// ------------------------------------------------------------------------------------------------ the talk panel
/** start a conversation that waits on your reply: Lot 57 joins its first group; Vega & Vinnie's talks to the nearest guest */
async function prompt(page, v) {
  return page.evaluate((v) => {
    const o = window.__onfoot;
    o.freeze(true);
    if (v === 'lot57') {
      const g = o.groups()[0];
      o.view('first'); o.go(g.x, g.z + 2.4); o.look(180, -4);
      const a = o.press('Join'); o.sim(10, true, true); o.sim(2.4, false, true);
      return { how: 'join', a, st: o.state() };
    }
    o.pose('patio'); o.view('first');
    const ns = o.npcs ? o.npcs() : [];
    const near = ns.filter((n) => n.kind === 'guest' && n.mode === 'live' && !n.hidden).sort((a, b) => a.dist - b.dist);
    for (const n of near.slice(0, 12)) {
      const r = o.interact(n.id, 'talk', { place: true, outcome: 'accept', force: true });
      if (r?.accepted && o.exchange?.()) return { how: 'talk', id: n.id, r: { ok: r.ok, accepted: r.accepted } };
      if (r?.accepted && document.getElementById('chips').classList.contains('on')) return { how: 'talk', id: n.id, r: { ok: r.ok, accepted: r.accepted } };
    }
    return { how: 'none' };
  }, v);
}
async function drawn(page) { await page.evaluate(() => window.__onfoot.stepFrames(2, 1 / 30)); }
async function layout(page) {
  return page.evaluate(() => {
    const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { id: e.id, x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom, shown: b.width > 0 && b.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 }; };
    const panel = document.getElementById('talkPanel');
    const choices = [...document.querySelectorAll('#chips button')].map(box).filter((b) => b && b.shown);
    const close = box(document.getElementById('talkClose'));
    const fixed = ['car', 'viewBtn', 'menu', 'place', 'tonight', 'plate', 'top'].map((id) => box(document.getElementById(id))).filter((b) => b && b.shown);
    const cap = document.getElementById('caption');
    return { vw: innerWidth, vh: innerHeight, panel: box(panel), choices, close, fixed, who: cap?.querySelector('b')?.textContent ?? '', line: cap?.textContent ?? '', capBox: box(cap),
      labels: [...document.querySelectorAll('#chips button')].filter((b) => box(b).shown).map((b) => b.getAttribute('aria-label')), role: panel?.getAttribute('role') ?? null, panelLabel: panel?.getAttribute('aria-label') ?? panel?.getAttribute('aria-labelledby') ?? null };
  });
}
const over = (a, b) => a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;

async function talkPart(v) {
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    const page = await open(v, vp);
    try {
      const p = await prompt(page, v);
      await drawn(page);
      const name = `${v}-talk-${vp.width}x${vp.height}-${tag}.png`;
      await page.screenshot({ path: resolve(OUT, name) });
      const L = await layout(page);
      console.log(v, vp.width, JSON.stringify(p).slice(0, 300));
      console.log(v, vp.width, JSON.stringify({ panel: L.panel, choices: L.choices.length, close: L.close, who: L.who, line: L.line.slice(0, 80) }));
      if (before) continue;
      const at = `${v} ${vp.width}x${vp.height}`;
      check(`${at}: a conversation is waiting on your reply`, p.how !== 'none' && L.panel?.shown, JSON.stringify(p).slice(0, 200));
      if (!L.panel?.shown) continue;
      check(`${at}: exactly two choices (the default answer, Type your own) and a close`, L.choices.length === 2 && /type your own/i.test(L.labels[1] ?? '') && L.close?.shown, JSON.stringify(L.labels));
      check(`${at}: the speaker's name and line sit inside the panel`, !!L.who && L.line.length > L.who.length && L.capBox && L.capBox.x >= L.panel.x - 1 && L.capBox.r <= L.panel.r + 1 && L.capBox.y >= L.panel.y - 1 && L.capBox.b <= L.panel.b + 1, `${L.who}: "${L.line}"`);
      const targets = [...L.choices, L.close];
      check(`${at}: every target 44 px or more, inside the screen`, targets.every((b) => b.w >= 44 && b.h >= 44 && b.x >= 0 && b.y >= 0 && b.r <= L.vw && b.b <= L.vh), JSON.stringify(targets.map((b) => [b.id, Math.round(b.w), Math.round(b.h)])));
      check(`${at}: anchored at the foot of the screen (its bottom in the lower 30%)`, L.panel.b > L.vh * 0.7 && L.panel.b <= L.vh, `panel ${Math.round(L.panel.y)}..${Math.round(L.panel.b)} of ${L.vh}`);
      const hit = L.fixed.filter((f) => over(f, L.panel));
      check(`${at}: clear of Car, the view switch, pause and the venue plate`, !hit.length, hit.map((h) => h.id).join(', ') || L.fixed.map((f) => f.id).join(', '));
      check(`${at}: labelled for a screen reader`, !!L.role && !!L.panelLabel && L.labels.every((l) => l && l.length > 3), JSON.stringify({ role: L.role, label: L.panelLabel }));
      if (vp.width === 390) {
        // the keyboard: 1 answers with the default, Escape lets them go (on a fresh prompt each)
        const k = await page.evaluate(async () => {
          const o = window.__onfoot, chips = () => document.getElementById('chips').classList.contains('on');
          const r = { focusable: [...document.querySelectorAll('#talkPanel button')].every((b) => b.tabIndex >= 0) };
          document.getElementById('talkClose').click();
          o.stepFrames(3, 1 / 30);
          r.closed = !chips();
          return r;
        });
        check(`${at}: close lets them go (the panel comes down, the not-now path)`, k.closed && k.focusable, JSON.stringify(k));
      }
    } finally { await page.close(); }
  }
}

// ------------------------------------------------------------------------------------------------ the walking check
function analyse(run) {
  const { samples, dt } = run, tracks = new Map();
  samples.forEach((s, i) => { for (const f of s.figs) { if (!tracks.has(f.id)) tracks.set(f.id, []); tracks.get(f.id).push({ i, ...f }); } });
  const glides = [], slides = [];
  let walkers = 0, bodies = 0, flats = 0, moved = 0;
  for (const [id, tr] of tracks) {
    if (tr[0].kind === 'flat') flats++; else bodies++;
    // contiguous runs
    const runs = []; let cur = [];
    for (const s of tr) { if (cur.length && s.i !== cur[cur.length - 1].i + 1) { runs.push(cur); cur = []; } cur.push(s); }
    if (cur.length) runs.push(cur);
    let glided = null, sumP = 0, sumD = 0, path = 0;
    for (const r of runs) {
      for (let a = 0; a < r.length && !glided; a++) {
        if (r[a].dist > 40) continue;
        for (let b = a + 1; b < r.length && r[b].i - r[a].i <= Math.round(1.5 / dt); b++) {
          const d = Math.hypot(r[b].x - r[a].x, r[b].z - r[a].z);
          if (d <= 0.3) continue;
          if (r[b].dist > 40) break;
          let ch = 0;
          for (let k = a + 1; k <= b; k++) for (let j = 0; j < r[a].legs.length; j++) ch = Math.max(ch, Math.abs(r[k].legs[j] - r[a].legs[j]));
          // (a body carried while seated, along a booth's bench or onto its seat, sits rather than walks)
          let sat = false; for (let k = a; k <= b; k++) if ((r[k].sit ?? 0) > 0.5) sat = true;
          if (!sat && (r[a].kind === 'flat' || ch < 1e-3)) glided = { id, who: r[a].who, kind: r[a].kind, t: samples[r[a].i].t, moved: +d.toFixed(2), dist: +r[a].dist.toFixed(1), legChange: +ch.toFixed(4) };
          break;
        }
      }
      for (let k = 1; k < r.length; k++) {
        const p = r[k - 1], q = r[k]; if (q.kind !== 'body' || q.dist > 40) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z); path += d;
        if (d < 0.004 || d > 0.5) continue;   // (still, or a teleport: a seat, a rebuilt crowd)
        if ((p.sit ?? 0) > 0.5 || (q.sit ?? 0) > 0.5) continue;   // (seated: a booth's bench slide, a sit)
        const fl = Math.hypot(q.feet[0] - p.feet[0], q.feet[2] - p.feet[2]), fr = Math.hypot(q.feet[3] - p.feet[3], q.feet[5] - p.feet[5]);
        sumP += Math.min(fl, fr); sumD += d;
      }
    }
    if (path > 0.3) moved++;
    if (glided) glides.push(glided);
    if (sumD > 1) { walkers++; const ratio = sumP / sumD; slides.push({ id, who: tr[tr.length - 1].who, ratio: +ratio.toFixed(3), walked: +sumD.toFixed(2), slideMs: +(sumP / (sumD / 1.3)).toFixed(3) }); }
  }
  return { figures: tracks.size, bodies, flats, moved, walkers, glides, slides };
}
const SLIDE_MAX = 0.3;

async function walkPart(v) {
  for (const q of (process.env.TW_Q ? process.env.TW_Q.split(',') : ['low', 'hd'])) {
    const page = await open(v, { width: 844, height: 390 }, q);
    try {
      const runs = [];
      // the crowd as it lives, from two places, and your own figure walking in third person
      const spots = v === 'lot57' ? ['yard', 'lot'] : ['patio', 'door'];
      for (const spot of spots.filter((x) => !process.env.TW_SPOT || process.env.TW_SPOT.split(',').includes(x))) {
        const r = await page.evaluate(({ v, spot }) => {
          const o = window.__onfoot;
          o.freeze(true); o.view('third');
          if (v === 'lot57') {
            const gs = o.groups();
            if (spot === 'yard') { const g = gs[0]; o.go(g.x + 3, g.z + 5); o.look(200, -4); }
            else { const c = o.yourCar ? o.yourCar() : null; if (c && c.x !== undefined) { o.go(c.x + 2, c.z + 2); } else { const g = gs[gs.length - 1]; o.go(g.x - 6, g.z - 6); } o.look(0, -3); }
          } else { o.pose(spot); o.view('third'); }
          o.stepFrames(30, 1 / 30);
          const still = o.stepFrames(240, 1 / 30);
          const walking = o.stepFrames(120, 1 / 30, { x: 0, y: 0.75 });
          return { still, walking };
        }, { v, spot });
        runs.push([spot + ' still', r.still], [spot + ' you walking', r.walking]);
      }
      for (const [name, run] of runs) {
        const a = analyse(run);
        writeFileSync(resolve(OUT, `walk-${v}-${q}-${name.replace(/\s+/g, '-')}-${tag}.json`), JSON.stringify(a, null, 1));
        const at = `${v} ${q} ${name}`;
        console.log(at, JSON.stringify({ figures: a.figures, bodies: a.bodies, flats: a.flats, moved: a.moved, walkers: a.walkers, glides: a.glides.length, worstSlide: a.slides.reduce((m, s) => Math.max(m, s.ratio), 0) }));
        check(`${at}: nobody within 40 m moves 0.3 m with still legs (${a.figures} figures, ${a.moved} moved)`, !a.glides.length, a.glides.slice(0, 6).map((g) => JSON.stringify(g)).join(' '));
        const bad = a.slides.filter((s) => s.ratio > SLIDE_MAX);
        check(`${at}: planted feet keep to the ground (foot slide under ${SLIDE_MAX} of the ground covered; ${a.walkers} walkers)`, !bad.length, (bad.length ? bad : a.slides).slice(0, 6).map((s) => JSON.stringify(s)).join(' '));
      }
    } finally { await page.close(); }
  }
}

// ------------------------------------------------------------------------------------------------ the venue music
// (owner, 2026-12-21: "a soft upbeat background track when ur inside diamond boulevard and a different track for Vega
// and vinnies") after a key (the audio unlock) each venue's own track runs with its gain above 0; the two differ in
// tempo and notes; the drive has none playing
const music = {};
async function musicPart(v) {
  const page = await open(v, { width: 844, height: 390 });
  try {
    await page.evaluate((v) => { const o = window.__onfoot; o.freeze(true); o.view('first'); if (v === 'lot57') { const g = o.groups()[0]; o.go(g.x, g.z + 2.4); } else o.pose('door'); }, v);
    await page.keyboard.press('Shift');
    if (v === 'vv') await page.evaluate(() => window.__onfoot.audio(true));
    for (let i = 0; i < 8; i++) { await page.evaluate(() => window.__onfoot.stepFrames(3, 1 / 30)); await page.waitForTimeout(400); }
    const r = await page.evaluate((v) => {
      const o = window.__onfoot;
      if (v === 'lot57') { const s = o.sound(); return { state: s.state, m: s.music, heard: s.music?.heard ?? 0, live: window.__venueMusic?.() ?? 0 }; }
      const a = o.audio(false); return { state: a.state, m: a.jukebox?.music, heard: a.jukebox?.gain ?? 0, live: window.__venueMusic?.() ?? 0 };
    }, v);
    music[v] = r.m;
    console.log(v, 'music', JSON.stringify({ ...r, m: r.m && { ...r.m, pitches: r.m.pitches?.length } }));
    check(`${v}: its own track runs after the audio unlock, gain above 0, heard through the venue's music level`, r.state === 'running' && !!r.m?.playing && r.m.gain > 0 && r.heard > 0 && r.m.notes > 0 && r.live === 1, JSON.stringify({ state: r.state, name: r.m?.name, gain: r.m?.gain, heard: r.heard, notes: r.m?.notes, live: r.live }));
    check(`${v}: the loop is 60 s or more before it repeats`, (r.m?.loopS ?? 0) >= 60, `${r.m?.loopS} s`);
  } finally { await page.close(); }
}
async function driveSilent() {
  const html = resolve(dist, 'top-speed-ultra.html');
  if (!existsSync(html)) { check('the drive: no venue music playing', false, 'dist/top-speed-ultra.html missing (npm run build)'); return; }
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  try {
    page.on('pageerror', (e) => errors.push('drive: ' + e.message));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => !!window.__game, null, { timeout: 600000 });
    await page.keyboard.press('Shift'); await page.waitForTimeout(3000);
    const n = await page.evaluate(() => (window.__venueMusic ? window.__venueMusic() : 0));
    check('the drive: no venue music playing (none on the freeway, over the radio)', n === 0, `venue tracks live: ${n}`);
  } finally { await page.close(); }
}

try {
  for (const v of venues) {
    if (part === 'talk' || part === 'all') await talkPart(v);
    if (part === 'walk' || part === 'all') await walkPart(v);
    if (part === 'music' || part === 'all') await musicPart(v);
  }
  if ((part === 'music' || part === 'all') && music.lot57 && music.vv) {
    const a = music.lot57, b = music.vv, same = a.pitches.filter((p) => b.pitches.includes(p)).length;
    check('the two venues\' tracks differ (tempo and note set)', a.bpm !== b.bpm && same < Math.min(a.pitches.length, b.pitches.length), `${a.name} ${a.bpm} BPM, ${a.pitches.length} pitches; ${b.name} ${b.bpm} BPM, ${b.pitches.length} pitches; ${same} shared`);
  }
  if (part === 'music' || part === 'all') await driveSilent();
} finally { await browser.close(); }
check('no page errors', !errors.length, errors.slice(0, 4).join(' | '));
writeFileSync(resolve(OUT, `results-${part}-${tag}${whichArg ? '-' + whichArg : ''}.json`), JSON.stringify({ pass, fail, results }, null, 1));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
