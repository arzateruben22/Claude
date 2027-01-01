// A scripted walk, for tools/trailer/capture.mjs (T3 "Friday Night in OC", control/trailers-2026-12-21/t3-friday-night/
// PLAN.md, "The one tool change"). Copy to tools/trailer/walk.mjs beside drift.mjs and apply capture-walk.patch.
// Same pattern as DRIFT_SRC: a function's source, run in the page. No game code changes: it only calls the walking
// page's own test hooks (window.__onfoot; src/onfoot/venues/sportsbar/main.ts and life.ts), as tests/chad-fans.mjs and
// tests/sportsbar-*.mjs do.
//
// Why: at Vega & Vinnie's the tool steps the page with walkStep, which moves you, the doors and the camera and draws.
// It does not run the guests, Chad's fans, the party guest, the screens or the lot's people (main.ts frameBody does).
// A walk shot runs the page's OWN frame loop on the tool's virtual clock, so everybody lives, frame by frame.
//
// A shot has `onfoot: { venue: 'stoppage', run: function* (w) { ... } }`. The generator sets things up, then yields once a
// frame:
//   yield { skip: n }          n frames nobody keeps (the tool draws them small, so they cost little)
//   yield { skip: n, pace: 2 } the same, two frames' worth of time in each; small: true draws even a single one small
//   yield {}                   the next recorded frame, 1/30 s of the bar's time
//   yield { pace: 2 }          the same with 2/30 s in it: shown for two frames it is real time ("on twos"), shown for
//                              one it is double speed. pace 0.6 is slow motion. The page's own cap is 0.1 s (pace 3)
//   yield { stick: { x: 0, y: 1, run: true } }   the same frame with the stick held: he walks or jogs (the page's own stepFrames)
// A run may not use anything outside itself: only its `w` (`w.o` is the shot's own `onfoot`, for its numbers).
export const WALK_SRC = `(h, run, o) => {
  // the bar's floor plan (u west, v north, metres; layout.ts) and the game's metres (x east, z south)
  const O = [-6616.5, -9333.8], A = [-0.909796, -0.415055], B = [0.415055, -0.909796], DEG = 180 / Math.PI;
  const at = (u, v) => [O[0] + u * A[0] + v * B[0], O[1] + u * A[1] + v * B[1]];
  const plan = (p) => { const dx = p[0] - O[0], dz = p[p.length - 1] - O[1]; return [dx * A[0] + dz * A[1], dx * B[0] + dz * B[1]]; };
  const flat = (p) => [p[0], p[p.length - 1]];
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[p.length - 1] - q[q.length - 1]);
  const ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const CHAD_SKIN = '#c4876a';                        // cast.ts: one guest in seven is dressed as Chad
  const w = {
    h, o: o ?? {}, n: 0, kept: 0, at, plan, dist, ease, mix, turn, log: [], notes: [], track: {}, eyes: {},
    note(what) { w.notes.push({ frame: w.kept, tick: w.n, what }); },
    clock(day, hour, week) { if (week != null) h.setWeek(week); return h.setClock(day, hour); },
    /** him at p, facing the point \`to\`; 'third' shows him, 'first' is his own eyes */
    stand(p, to, view = 'third') {
      h.view(view); const q = h.go(p[0], p[1]); if (!q) throw new Error('nowhere to stand at ' + p.map((v) => v.toFixed(1)));
      w.face(to); return [q.x, q.z];
    },
    me() { const q = h.pos(); return [q.x, q.z]; },
    face(to) { const m = w.me(); h.look(Math.atan2(to[0] - m[0], to[to.length - 1] - m[1]) * DEG, 0); },
    /** a point by him: metres ahead of him, metres to his left, height */
    by(ahead, left, y) { const q = h.pos(), a = q.heading; return [q.x + Math.sin(a) * ahead + Math.cos(a) * left, y, q.z + Math.cos(a) * ahead - Math.sin(a) * left]; },
    lens(eye, look) { h.camera([...eye, ...look]); w.eye = eye; },
    /** the lens on its way from one [eye, look] to another */
    push(a, b, k) { const e = ease(k); w.lens(mix(a[0], b[0], e), mix(a[1], b[1], e)); },
    guests() { return h.npcs().filter((n) => n.kind === 'guest' && n.mode === 'live').map((n) => ({ ...n, p: at(n.u, n.v) })); },
    /** one Chad: every guest in his suit goes home (life.ts sendHome) */
    oneChad() {
      const g = w.guests(), by = h.fanCast ? new Set(h.fanCast(g.map((n) => n.id)).filter((c) => c.cast === 'chad').map((c) => c.id)) : null;
      const out = g.filter((n) => (by ? by.has(n.id) : n.skin === CHAD_SKIN)); for (const n of out) h.sendHome(n.id);
      w.note('sent home ' + out.length + ' dressed as Chad'); return out.length;
    },
    /** nobody in the lens: guests within r metres of the line from the eye to the subject go home (more room near the eye), and so does
     *  anyone in the frame who stands nearer than the subject */
    clear(eye, to, r = 0.6, keep = []) {
      const a = flat(eye), b = flat(to), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.max(0.01, dx * dx + dz * dz), far = Math.sqrt(L), mid = Math.atan2(dx, dz); let k = 0;
      for (const n of w.guests()) {
        if (keep.includes(n.id)) continue;
        const t = Math.min(1, Math.max(0, ((n.p[0] - a[0]) * dx + (n.p[1] - a[1]) * dz) / L)), d = Math.hypot(n.p[0] - a[0] - dx * t, n.p[1] - a[1] - dz * t);
        const e = dist(n.p, a), off = Math.abs(turn(Math.atan2(n.p[0] - a[0], n.p[1] - a[1]) - mid));
        if (d < r + (t < 0.4 ? 0.3 : 0) || (e < far - 0.4 && off < 0.43 + 0.3 / Math.max(0.4, e))) { h.sendHome(n.id); k++; }
      }
      w.note('sent home ' + k + ' in the lens'); return k;
    },
    /** everyone built and in place before the first kept frame (no pop-in); after every move of the lens */
    ready() { h.buildAll?.(); h.buildLotFolk?.(); },
    /** the party guest and the walk-by hellos run ahead, unseen, in steps of 1/30 s, until \`stop(report)\` (life.ts socialReport). The caption
     *  strip goes on the page's own frames, which stand still meanwhile, and nobody comes up to you while it is on: so it goes here after
     *  three of the room's seconds, as it would there (lot57/hud.ts caption; life.ts quiet) */
    ahead(seconds, stop) {
      const on = (id) => document.getElementById(id)?.classList?.contains('on'); let up = 0;
      h.freeze(true); let r = h.social(0), t = 0;
      while (t < seconds && !stop(r)) {
        r = h.social(1 / 30); t += 1 / 30;
        if (on('caption') && !on('chips')) { if ((up += 1 / 30) > 3) { document.getElementById('caption').classList.remove('on'); up = 0; } } else up = 0;
      }
      h.freeze(false); w.note('ran the room ahead ' + t.toFixed(1) + ' s'); return t < seconds ? r : null;
    },
    /** a Friday night at the bar: the same crowd in every shot (\`crowd\` is its seed), and one Chad */
    friday(hour = 21) { if (w.o.crowd != null) h.seed(w.o.crowd); w.clock('Fri', hour, 51); w.oneChad(); w.ready(); },
    /** the party guest: the same person in every shot, because Chad stands at the door while the room picks one (life.ts recruitParty) */
    party() {
      w.stand(at(10.9, 1.2), at(10.9, 6)); const r = w.ahead(40, (q) => !!q.partyAt); if (!r) throw new Error('nobody was picked for the party');
      const g = r.partyAt, who = h.fanCast ? h.fanCast([g.id])[0]?.cast : w.guests().find((n) => n.id === g.id)?.skin; w.note('the party guest is ' + g.name + ', ' + who); return g;
    },
    /** the floor in front of the bar full of one side's supporters: anybody else there goes home, the clock is set again, new guests
     *  come in (crowd.ts settle, crowdAt), until it is their crowd */
    supporters(side, hour) {
      const floor = (n) => n.u > 20 && n.u < 26.3 && n.v > 3.4 && n.v < 10.6; let k = 0, on = [];
      for (; k < 40; k++) {
        w.oneChad(); h.crowdAt('standing floor', 99); w.oneChad(); on = w.guests().filter(floor);
        const off = on.filter((n) => n.team !== side || n.fan < 0.4); if (off.length <= 2 && on.length >= 12) break;
        for (const n of off) h.sendHome(n.id); w.clock('Fri', hour, 51);
      }
      w.notes = w.notes.filter((n) => !/dressed as Chad/.test(n.what)); w.note(k + ' rounds; on the floor ' + JSON.stringify(on.map((n) => n.team)));
    },
    /** which way each guest faces, radians (main.ts cast().where) */
    headings() { const m = new Map(), list = h.cast().where; for (const n of w.guests()) { const c = list.find((q) => dist([q.x, q.z], n.p) < 0.08); if (c) m.set(n.id, Math.atan2(c.face.x - c.x, c.face.z - c.z)); } return m; },
    /** no wall, post or counter between the lens and the subject */
    seen(eye, to, y = 1.5) { return !h.rayHits(eye[0], y, eye[eye.length - 1], to[0], y - 0.1, to[to.length - 1]).some((q) => q.d < dist(eye, to) - 0.6 && !/^lod|person|bone/.test(q.name)); },
    /** a head in the frame's pixels: [x, the eyes' y, the y just over the hair]. The bar hangs its own bubbles at the eyes plus 0.32 m
     *  (speech.ts head); eyes are 1.50 to 1.70 m over the floor (the game's own figures, measured): 1.70 is Chad's and the guard's */
    head(p, eyes = 1.55) {
      const [u, v] = plan(p), y = (h.pos().y ?? 0) + eyes, a = h.project(u, v, y), b = h.project(u, v, y + 0.32), px = (q) => Math.round(q * devicePixelRatio);
      return a.front ? [px(a.x), px(a.y), px(b.y)] : null;
    },
  };
  // where each tracked head is in the frame, for the bubbles: \`track\` is name -> 'me' | a guest's id | () => [x, z];
  // \`eyes\` is name -> metres over the floor, if 1.55 isn't right for them (seated, the figures' eyes are about as high as standing)
  const row = () => {
    const heads = {}; let list = null, way = null;
    for (const [k, who] of Object.entries(w.track)) {
      let p = null, a = null;                                        // (the figures' eyes are 0.19 m in front of where they stand)
      if (who === 'me') { p = w.me(); a = h.pos().heading; } else if (typeof who === 'function') p = who();
      else { list ??= w.guests(); p = list.find((n) => n.id === who)?.p ?? null; way ??= w.headings(); a = way.get(who) ?? null; }
      if (p && a != null) p = [p[0] + Math.sin(a) * 0.19, p[p.length - 1] + Math.cos(a) * 0.19];
      if (p && w.eye && dist(p, w.eye) < 0.45) { heads[k] = null; continue; }        // (through his own eyes: no head of his)
      if (p) heads[k] = w.head(p, w.eyes[k] ?? (who === 'me' || k === 'guard' ? 1.7 : 1.55));
    }
    let said; try { said = h.speech().lines.map((l) => l.text); } catch { said = undefined; }   // what the game itself is saying now
    let fans; try { const f = h.fans?.(); if (f && f.phase !== 'idle') fans = { t: f.t, photos: f.photos, up: f.bubbles.map((b) => b.text) }; } catch { fans = undefined; }
    // every face near the lens, for the cut's check that no bubble covers one
    const faces = []; if (w.eye) for (const n of (list ??= w.guests())) if (dist(n.p, w.eye) < 7) { const q = w.head(n.p); if (q && q[0] > -60 && q[0] < innerWidth * devicePixelRatio + 60) faces.push(q); }
    w.log.push({ f: w.kept, heads, faces, said: said?.length ? said : undefined, fans });
  };
  const it = run(w); let stick = null;                              // (the last yield's stick: every tick until the next one holds it)
  return {
    /** the script to its next frame: { done } | { skip, pace, small } | { pace } */
    next() { const r = it.next(); stick = r.value?.stick ?? null; return r.done ? { done: true } : { skip: r.value?.skip ?? 0, pace: r.value?.pace ?? 1, small: !!r.value?.small }; },
    /** one frame of the page's own loop */
    tick(ms, keep) { if (stick) h.stepFrames(1, ms / 1000, stick, 2); window.__tick(ms); if (stick) h.freeze(false); w.n++; if (keep) { row(); w.kept++; } },
    report() { return { frames: w.kept, ticks: w.n, notes: w.notes, log: w.log }; },
  };
}`;
