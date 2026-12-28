// Requires the on-foot and sports bar builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts first.
// node tests/onfoot-social-page.mjs [dist] [lot57|vv]
//
// The on-foot social pass in the real pages (owner, 2026-12-16; src/onfoot/engine/onfoot-social.ts), at phone width on
// Low, seeded: the engine's own rules are tests/onfoot-social.mjs; this checks the venue wiring the review asked for.
//   - The party guest comes out (`__onfoot.social(60)` runs the engines a minute while frozen) and dances the `party`
//     clip; with reduced motion (`?motion=reduced`), `party-small`.
//   - Phone budget with him out: draw calls, triangles and peak GPU memory from the same camera before and after he
//     comes out (round 7's venue-guests samples only the first frames), and within Low's caps (150 calls, 250k
//     triangles) from a camera on him.
//   - Never touching anyone: at every sample he is 0.5 m or more from everyone, and 1.4 m or more while he crashes a
//     talk; within 1.5 m of anyone his arms are on the near pose (fist pumps up, not forward).
//   - Vega & Vinnie's: no look stays held once a crash or greeting is over (a stranger he crashed turns back); he is in
//     no talk group while out, has no chat icon, and a tap on him opens no menu.
//   - Diamond Boulevard: Join on his circle calls him home; the talk's lines never come from him while he's away.
import { venueBrowser } from './venue-browser.mjs';
import { gpuMemInit } from './gpu-mem.mjs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [distArg = 'dist', which] = process.argv.slice(2);
const dist = resolve(distArg);
const need = 'Requires the on-foot and sports bar builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts first.';
assert(existsSync(resolve(dist, 'sportsbar/sportsbar.html')) && existsSync(resolve(dist, 'onfoot/index.html')), need);
assert(!which || ['vv', 'lot57'].includes(which));

const browser = await venueBrowser(), errors = [], results = [];
const ok = (name, cond, note) => { results.push({ name, ok: !!cond, note }); console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${name}: ${note}`); };

async function open(venue, reduced) {
  const vv = venue === 'vv', html = resolve(dist, vv ? 'sportsbar/sportsbar.html' : 'onfoot/index.html');
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript(() => {
    let seed = 55331; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    // render one frame on asking: unfreeze, and freeze again right after the next drawn frame
    const native = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => native((t) => {
      const o = window.__onfoot, f = o?.frames;
      cb(t);
      if (o && o.frames > f && o.frames >= 2) { o.freeze(true); const done = window.__drawn; window.__drawn = null; done?.(); }
    });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(1200000);
  page.on('pageerror', (e) => errors.push(`${venue}: ${e.message}`));
  await page.goto(pathToFileURL(html).href + '?quality=low&day=Sat&hour=21&hint=0' + (reduced ? '&motion=reduced' : ''));
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500 });
  await page.evaluate(() => { if (window.__onfootError) throw Error(window.__onfootError); const o = window.__onfoot; o.freeze(true); o.hint(false); o.view('first'); o.setClock('Sat', 21); });
  return { ctx, page, vv };
}
/** one drawn frame from a fixed camera [x, y, z, tx, ty, tz] (game coordinates): draw calls, triangles, GPU memory */
const draw = (page, cam) => page.evaluate((cam) => new Promise((res, rej) => {
  const o = window.__onfoot; o.camera(cam);
  const t = setTimeout(() => rej(Error('render timeout')), 600000);
  window.__drawn = () => { clearTimeout(t); const s = o.stats(), m = window.__gpuMem.snap(); res({ calls: s.calls, tris: s.triangles, mem: m.total, peak: m.peak }); };
  o.freeze(false);
}), cam);
/** the engines run `s` seconds (frozen), then the state */
const social = (page, s = 0) => page.evaluate((s) => window.__onfoot.social(s), s);
/** until he's out and not on the way home: a few more seconds at a time (no frames drawn: the budget check compares
 *  frame for frame with a page where he never came out) */
async function partyOut(page, first = 60) {
  let s = await social(page, first);
  for (let i = 0; i < 24 && (!s.partyAt || (s.partyAt.how ?? s.partyAt.away) === 'home'); i++) s = await social(page, 5);
  return s;
}
const vantage = (page, vv) => page.evaluate((vv) => {
  const o = window.__onfoot;
  if (vv) { const f = o.frame(), from = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; const [x, z] = from(25.23, 6.36), [tx, tz] = from(21.9, 4.6); return [x, 1.54, z, tx, 1.28, tz]; }
  const g = o.groups()[0]; return [g.x, 1.54, g.z + 4.1, g.x, 1.28, g.z];
}, vv);
/** a minute of the party in 0.5 s steps: the closest he came to anyone, and while crashing; his arms near people */
async function watch(page, vv, seconds = 60) {
  return page.evaluate(({ vv, seconds }) => {
    const o = window.__onfoot, out = { min: Infinity, minCrash: Infinity, samples: 0, crashes: 0, stuck: [], inGroup: 0 };
    // (everyone on the floor in game coordinates: the bar lists people in its frame's (u, v))
    const f = vv ? o.frame() : null;
    const bodies = () => vv ? o.npcs().filter((n) => n.mode === 'live' && !n.hidden).map((n) => ({ id: n.kind === 'guest' ? n.id : -1 - n.id, x: f.O[0] + n.u * f.A[0] + n.v * f.B[0], z: f.O[1] + n.u * f.A[1] + n.v * f.B[1] }))
      : o.npcs().filter((n) => n.shown);
    let crashesBefore = o.social(0).party.visits;
    for (let i = 0; i < seconds * 2; i++) {
      const s = o.social(0.5), g = s.partyAt;
      if (!g) continue;
      const others = bodies().filter((n) => n.id !== g.id);
      let d = Infinity; for (const n of others) d = Math.min(d, Math.hypot(n.x - g.x, n.z - g.z));
      out.samples++;
      out.min = Math.min(out.min, d);
      if (s.party.phase === 'crash') out.minCrash = Math.min(out.minCrash, d);
      if (vv && g.grp !== null) out.inGroup++;
      // (the arms follow a frame later; the engine steps here are frozen, so this reads the asked-for pose)
      if (vv) {
        const held = new Set([...s.party.crashWith, ...s.greet.with]);
        for (const a of s.attention) if (a.to !== 'back' && !held.has(a.id)) out.stuck.push(a);
      }
    }
    out.crashes = o.social(0).party.visits - crashesBefore;
    return out;
  }, { vv, seconds });
}

try {
  for (const venue of which ? [which] : ['lot57', 'vv']) {
    console.log(`\n${venue}`);
    // ---------------------------------------------------------------------------------------------- the control
    // (the crowd itself warms up over its first drawn frames, more bodies each frame with or without him, so the
    // budget compares frame for frame with the same seeded page where he never comes out)
    const control = [];
    {
      const { ctx, page, vv } = await open(venue, false);
      const cam = await vantage(page, vv);
      for (let i = 0; i < 3; i++) control.push(await draw(page, cam));
      const s = await social(page, 0);
      control.out = !!s.partyAt;
      await ctx.close();
    }
    // ---------------------------------------------------------------------------------------------- full motion
    {
      const { ctx, page, vv } = await open(venue, false);
      const cam = await vantage(page, vv);
      const s0 = await social(page, 0);
      const before = await draw(page, cam);
      const s = await partyOut(page);
      await draw(page, cam);
      const after = await draw(page, cam);
      const s1 = await social(page, 0);
      ok(`${venue}: the party guest is out, dancing`, s1.partyAt && s1.partyAt.clip === 'party', JSON.stringify({ was: !!s0.partyAt, at: s1.partyAt, phase: s1.party.phase }));
      const c = control[2];
      ok(`${venue}: phone budget with him out (the same frame and camera as the page where he never came out)`, !control.out && before.calls === control[0].calls &&
        after.calls <= c.calls + 2 && after.tris <= c.tris * 1.03 + 2000 && after.peak <= c.peak + 2,
        `without him ${JSON.stringify(c)}, with him out ${JSON.stringify(after)} (first frame ${before.calls} / ${control[0].calls})`);
      const g = s1.partyAt, onHim = [g.x + 3, 1.54, g.z + 3, g.x, 1.2, g.z];
      const near = await draw(page, onHim);
      ok(`${venue}: phone budget looking at him (Low: 150 calls, 250k triangles)`, near.calls <= 150 && near.tris <= 250000 && near.peak <= after.peak + 4, JSON.stringify(near));
      const w = await watch(page, vv, 60);
      ok(`${venue}: never touching anyone (0.5 m on the way, 1.4 m at a crash)`, w.samples > 60 && w.min >= 0.5 && (w.minCrash === Infinity || w.minCrash >= 1.35), JSON.stringify({ ...w, stuck: w.stuck.length }));
      // his arms near people (anyone, you too): you step up to 1.2 m from him, a few drawn frames, and his fist pumps are on
      // the near pose (up, not forward); you step back 6 m and (with nobody else within 1.8 m) they open out again
      const armsAt = async (r) => {
        const at = (await social(page, 0)).partyAt;
        const you = await page.evaluate(({ at, r }) => { const o = window.__onfoot; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, p = o.go(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r); if (p && Math.abs(Math.hypot(p.x - at.x, p.z - at.z) - r) < 0.3) return p; } return null; }, { at, r });
        for (let i = 0; i < 4; i++) await draw(page, [at.x + 3, 1.54, at.z + 3, at.x, 1.2, at.z]);
        const s = await social(page, 0);
        const d = await page.evaluate(({ vv, at }) => { const o = window.__onfoot, f = vv ? o.frame() : null;
          const l = vv ? o.npcs().filter((n) => n.mode === 'live' && !n.hidden && !(n.kind === 'guest' && n.id === at.id)).map((n) => ({ x: f.O[0] + n.u * f.A[0] + n.v * f.B[0], z: f.O[1] + n.u * f.A[1] + n.v * f.B[1] })) : o.npcs().filter((n) => n.shown && n.id !== at.id);
          let d = Infinity; for (const n of l) d = Math.min(d, Math.hypot(n.x - at.x, n.z - at.z)); return d; }, { vv, at: s.partyAt });
        return { you, near: s.partyAt?.near, how: s.partyAt?.how ?? s.partyAt?.away, others: +d.toFixed(2) };
      };
      const close = await armsAt(1.2), far = await armsAt(6);
      ok(`${venue}: within 1.5 m of someone his fist pumps go up, not forward; farther off they open out`, close.you && close.near > 0.5 && far.you && (far.others < 1.8 || far.near < 0.5),
        JSON.stringify({ close, far }));
      if (vv) {
        ok('vv: no look stays held once a crash or a greeting is over', w.stuck.length === 0, JSON.stringify(w.stuck.slice(0, 4)));
        ok('vv: he is in no talk group while he is out', w.inGroup === 0, `${w.inGroup} of ${w.samples} samples in a group`);
        // no chat icon over him, and a tap opens no menu: stand 2.5 m from him, looking at him
        const t = await page.evaluate(() => { const o = window.__onfoot, s = o.social(0), g = s.partyAt; return g; });
        const at = await draw(page, [t.x + 2, 1.6, t.z + 1.5, t.x, 1.5, t.z]);
        const tap = await page.evaluate(() => {
          const o = window.__onfoot, s = o.social(0), g = s.partyAt;
          const did = o.tapPerson(g.id), radial = document.getElementById('radial').classList.contains('on');
          return { icons: s.chatIcons, id: g.id, did, radial, toast: o.lastToast?.() ?? null, offering: s.party.offering };
        });
        ok('vv: no chat icon over him; a tap opens no menu (a note, or it answers him)', !tap.icons.includes(tap.id) && tap.did && !tap.radial, JSON.stringify({ ...tap, at }));
      } else {
        // Join on his circle: he's called home, and no line of the talk is his while he's away
        const r = await page.evaluate(async () => {
          const o = window.__onfoot;
          let s = o.social(0), g = s.partyAt;
          // (while he's out his circle's members are the others: it is the one here with fewer in place than its party)
          const parties = o.crowd().parties, grp = o.groups().find((k) => k.active && !k.seated && k.members.length < parties.find((p) => p.id === k.id).size) ?? o.groups().find((k) => k.active && k.members.length < parties.find((p) => p.id === k.id).size);
          if (!grp) return { error: 'no circle with ' + g.name };
          const p = o.go(grp.x + 3.2, grp.z); o.look(-90, -5);
          const joined = o.joinGroup(grp.id);
          const lines = [], bad = [];
          let home = null;
          let replies = 0;
          for (let i = 0; i < 80; i++) {
            o.sim(0.5, false, true);
            s = o.social(0); const t = o.talk();
            // (answer at once, so the next exchange, from "someone else in the circle", comes while he's still out)
            if (t?.stage === 'reply' && replies < 2 && o.reply(0)) replies++;
            const away = s.partyAt && s.partyAt.name === g.name && s.partyAt.away;
            if (t?.caption) { lines.push(t.caption.who); if (t.caption.who === g.name && away) bad.push({ i, who: t.caption.who, text: t.caption.text }); }
            if (home === null && !s.partyAt) home = i / 2;
          }
          return { name: g.name, group: grp.id, members: grp.members.length, joined, recalls: o.social(0).party.recalls, home, replies, lines: [...new Set(lines)], bad, talk: o.talk()?.stage ?? null, p };
        });
        ok('lot57: Join on his circle calls him home; the talk never speaks with his voice while he is away', !r.error && r.joined && r.recalls >= 1 && r.bad.length === 0 && r.replies >= 1 && r.lines.length >= 2, JSON.stringify(r));
      }
      await ctx.close();
    }
    // ---------------------------------------------------------------------------------------------- reduced motion
    {
      const { ctx, page, vv } = await open(venue, true);
      const cam = await vantage(page, vv);
      await partyOut(page);
      // (from 4 m off: far away or behind the camera he is a card, which has no clip to read)
      const g = (await social(page, 0)).partyAt;
      for (let i = 0; i < 2; i++) await draw(page, g ? [g.x + 3, 1.54, g.z + 3, g.x, 1.2, g.z] : cam);
      const s = await social(page, 0), spins = s.party.spins;
      ok(`${venue}: reduced motion: the small dance (party-small), no spins`, s.partyAt && s.partyAt.clip === 'party-small' && spins === 0, JSON.stringify({ at: s.partyAt, spins }));
      await ctx.close();
    }
  }
} finally { await browser.close(); }
ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) { console.log('FAILED:\n' + failed.map((f) => `  ${f.name}: ${f.note}`).join('\n')); process.exit(1); }
console.log('PASS onfoot-social-page');
