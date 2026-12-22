// T3 "Friday Night in OC" (2026-12-21; owner: "Also generate 3 different style trailers for this game too";
// owner-refs/briefs/trailers-three-styles-2026-12-21.md; control/trailers-2026-12-21/t3-friday-night/PLAN.md).
// 9:16, 1080 x 1920, 35.9 s. Append to tools/trailer/shots.mjs: it adds itself to PROMO_SHOTS, which capture.mjs reads.
// The drives use T1's camera on rails (rig.mjs and capture-rig.patch: `at`, `rig`, `drive`, `door`, `clock`, `tiles`); the
// walks use walk.mjs and capture-walk.patch (`onfoot.run`, `settings`, `css`, `pace`, `street`, `unit`).
// Two skies hold a hair before full night, because a car's headlights are two flat round glows by then (carModels.ts:56): the street
// after the siren is the game's own Live sky at 7:52 PM in June (the page calls that night 0.55), and the jog to the car is 4:36 PM in
// December, which is the same sun (1.6 degrees up, night 0.55).
// The numbers in the comments are the cuts in cut.json and storyboard.jpg. Every shot with Chad in it waits for claude/chad-hair-2026-12-21 (black
// hair, the diamond watch, then thick black sunglasses, a black and white suit, diamond studs), or the trailer shows an old Chad. Every shot in the
// bar also waits for the crowd (claude/people-variety-2026-12-21): then choose `crowd` again. Frame counts are kept frames. "On twos": pace 2, each kept frame shown for two, so it plays at real speed.
// `crowd` is the seed of the Friday crowd: the same number in every bar shot keeps the same people in all of them. If a
// reference frame shows a poor cast (two of the same woman in front, a party guest who doesn't read), change it in all.
// Places: [x, z] in the game's metres (x east, z south); w.at(u, v) is the bar's own floor plan (layout.ts).
const FN_VERT = { size: '1080x1920', dpr: 2, promo: true, quality: 'ultra' };
const FN_HUD = '.hud, .tbar, .hud-assists, .toast, .toasts, [class*="toast"], .notices, .corner, .touch, .touch-hint, .touch-knob, .touch-rod, .touch-pedals, .asw-knob, .asw-track, .venue-prompt, .venue-park, .street-prompt, .pintro';
const FN_CAR = { car: 'rossini-scarlatta', cam: 'chase', hud: false, hide: FN_HUD, warm: 0, settle: 30 };            // the Rovente
const FN_DUSK = { time: 'sunset', sky: { from: '2026-06-21T19:52:00-07:00', step: 0 }, weather: 'clear', density: 'light' };   // the street after the siren
const FN_CHAD = { character: 'chad', packTest: true };                                                              // on foot as Chad (test-mode build)
// the walking page with nothing over it; a shot that shows one of the game's own panels has its own list
const FN_BARE = '#hud, .hud, .panel, .toast, #toast, #stick, #actions, #place, #credit, #fade, #idCard, #chatBox, [data-passport]';

export const FRIDAY_NIGHT = [
  // 1. WING. The hook, and the strongest picture: Harbor Boulevard at sunset, facing south to El Azahar, the orange blossom
  // hologram over the Katella plaza. The Rovente rolls its last 1.2 m at the lens and stops; its butterfly door goes up on
  // the beat and points into the blossom. The lens stands on the road and creeps in 0.6 m, 1.6 m further back than the first plan so the wing keeps clear of the top (brake 0.36: at rest on frame 14, 9 with the
  // faster cars, before the latch on 15). `clock` holds the holograms where
  // the composition wants them. [merge: neon3 for the street's look, doors for the door; without the doors: fn1b]
  { id: 'fn1-wing', ...FN_VERT, ...FN_CAR, frames: 61, seed: 3301, time: 'sunset', weather: 'clear', density: 'light', start: 'Anaheim: Harbor Blvd', clock: 2,
    at: { city: [-7893, -9560, 3.1416], s: 7.7, v: 3.4 }, drive: { brake: [[0, 0.36]] }, door: [[0, 0], [15, 0], [42, 1], [60, 1]],
    rig: { on: 'city', keys: [{ f: 0, at: [-7893.92, 0.5, -9576.6], look: [-7891.70, 2.6, -9562.0], fov: 50 }, { f: 60, at: [-7893.84, 0.52, -9576.0], look: [-7891.70, 2.6, -9561.6], fov: 50 }] },
    note: 'the car arrives, the wing goes up into the orange blossom' },
  // [today's build] the same without the door
  { id: 'fn1b-wing-shut', ...FN_VERT, ...FN_CAR, frames: 61, seed: 3301, time: 'sunset', weather: 'clear', density: 'light', start: 'Anaheim: Harbor Blvd', clock: 2,
    at: { city: [-7893, -9560, 3.1416], s: 7.7, v: 3.4 }, drive: { brake: [[0, 0.36]] },
    rig: { on: 'city', keys: [{ f: 0, at: [-7893.92, 0.5, -9576.6], look: [-7891.70, 2.6, -9562.0], fov: 50 }, { f: 60, at: [-7893.84, 0.52, -9576.0], look: [-7891.70, 2.6, -9561.6], fov: 50 }] },
    note: 'fallback for fn1-wing: the car arrives' },

  // 2 and 3. HERO, then ALONE. One take, two lenses. Vega & Vinnie's lot in the last sun (4:30 PM in this week's late
  // December). Frames 0 to 9: the diamond watch on his left wrist, held. Then up to his face; his hand to his sunglasses and the lens glint at
  // frame 23 (the Fan Club press), half a beat early on purpose. Frames 46 to 76, on twos: from 7 m, the same man, nobody. The press finds no one within 35 m, so
  // the game plays its own ending: he holds the pose and says "…Tough crowd." A Thursday, because on that day's seed no
  // one stands in this aisle (every other day at this hour has somebody, or a second Chad, in the picture); no
  // day shows on screen. [merge: chad-hair]
  { id: 'fn2-hero', ...FN_VERT, car: 'rossini-scarlatta', frames: 77, seed: 3302, settings: FN_CHAD, time: 'sunset',
    onfoot: { venue: 'stoppage', hide: FN_BARE, run: function* (w) {
      const h = w.h; w.clock('Thu', 16.5);
      w.stand([-6610, -9394.6], [-6619.6, -9391.8]); w.track.chad = 'me';
      const a = [w.by(0.47, 0.78, 1.04), w.by(0.09, 0.42, 0.95)], b = [w.by(1.14, -0.3, 1.2), w.by(0, -0.15, 1.55)];   // the watch: 0.1 m ahead, 0.44 m to his left, 0.94 m up
      w.lens(...a); w.ready(); yield { skip: 30 };
      for (let f = 0; f < 46; f++) { if (f === 23) w.note('press ' + h.fanPress()); w.push(a, b, (f - 9) / 19); yield {}; }
      w.lens([-6616.97, 1.3, -9393.5], [-6609.99, 2.0, -9394.55]); w.ready();
      for (let f = 0; f < 31; f++) yield { pace: 2 };
      w.note('solo ' + JSON.stringify(h.fans?.().log?.slice(-2) ?? null));
    } }, note: 'the hero shot, and then nobody' },

  // 4. DOOR. The back door at dusk. One locked lens over Chad's shoulder, on twos: a brick-film two-shot. Chad asks; the guard thinks about
  // it; "Not sure. Ask at the bar." is his second line for a question, so one question is asked before the camera rolls. The game says both
  // (`say`), the cut draws both. No typing box and no ID line: the words get the time instead. [merge: chad-hair]
  { id: 'fn4-door', ...FN_VERT, car: 'rossini-scarlatta', frames: 71, seed: 3304, settings: FN_CHAD, time: 'sunset',
    onfoot: { venue: 'stoppage', hide: FN_BARE, run: function* (w) {
      const h = w.h, line = 'Do you know who I am?'; w.clock('Thu', 16.95);
      const guard = w.at(9.4, 17.035); w.stand(w.at(9.55, 18.385), guard); w.track.chad = 'me'; w.track.guard = () => guard;
      const eye = w.at(11.5, 19.035), look = w.at(9.25, 17.385); w.lens([eye[0], 1.5, eye[1]], [look[0], 1.68, look[1]]); w.ready();
      yield { skip: 12 };
      w.note('first question: ' + h.say(line, 'guard').reply); yield { skip: 110 };          // (he answers, and is quiet again)
      for (let f = 0; f < 71; f++) { if (f === 36) w.note('second question: ' + h.say(line, 'guard').reply); yield { pace: 2 }; }   // (he answers as his bubble comes up, five captures later)
    } }, note: 'the guard has not heard of him' },

  // 5 and 6. WAIT, then STAMPEDE. One take, two lenses. Friday, 9 PM. The game's own pick of where the most women can reach him. Frames 0 to
  // 45, slow motion (0.45): the nearest of them, a metre away, turns; her eyes become hearts. Frames 46 to 106, double
  // speed: they come from all sides to their places in front of him, phones up. In the first-person view he isn't drawn, so the lens stands
  // up to 1.3 m behind his eyes and takes in the arc of them (from his eyes it held two faces). [merge: people-variety]
  { id: 'fn5-fans', ...FN_VERT, car: 'rossini-scarlatta', frames: 107, seed: 3305, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); h.view('third');
      if (!h.fanStage(5)) throw new Error('no place with room for the fans');
      w.track.chad = 'me'; w.ready(); yield { skip: 12 };
      // her: one of the four nearest (the club always picks those) who stands side-on to him, so the turn is seen and is done
      // before she sets off (a picked fan turns 55 % of the way in her 0.4 s of waiting; the head does the rest). His spot
      // moves by a metre or so if nobody there suits
      const m0 = w.me(), to = w.by(4, 0, 0), way = w.headings(); let her = null, him = m0;
      for (const [x, z] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const at = h.go(m0[0] + x * 1.1, m0[1] + z * 1.1); if (!at) continue; const p = [at.x, at.z];
        for (const e of h.fanEligible().map((q) => ({ id: q.id, p: [q.x, q.z], sat: q.seated, d: w.dist([q.x, q.z], p) })).sort((a, b) => a.d - b.d).slice(0, 4)) {
          if (e.d < 2 || e.d > 9 || !way.has(e.id)) continue;
          const off = Math.abs(w.turn(Math.atan2(p[0] - e.p[0], p[1] - e.p[1]) - way.get(e.id))), cost = Math.max(0, off - 1.4) * 3 + Math.max(0, 0.6 - off) + (e.sat ? 1 : 0) + e.d * 0.05 + Math.hypot(x, z) * 0.15;
          if (!her || cost < her.cost) { her = { ...e, off: Math.round(off * 57.3), cost }; him = p; }
        }
      }
      h.go(...him); w.face(to); w.ready(); yield { skip: 4 };
      w.track.her = her.id; w.note('her ' + JSON.stringify(her));
      const dx = (him[0] - her.p[0]) / her.d, dz = (him[1] - her.p[1]) / her.d, y = 1.62;     // from her to him (seated or standing, the figures' eyes are about as high)
      const lens = (d) => [[her.p[0] + dx * d, y + 0.02, her.p[1] + dz * d], [her.p[0] - dz * 0.12, y, her.p[1] + dx * 0.12]];
      w.clear(lens(1.35)[0], her.p, 0.45, [her.id]); w.lens(...lens(1.35)); w.ready(); yield { skip: 4 };
      w.note('press ' + h.fanPress()); yield { skip: 7 };                  // (the room picks its fans 0.4 s after the press: frame 11; they set off at 0.8 s: frame 38)
      for (let f = 0; f < 46; f++) { w.push(lens(1.35), lens(1.2), f / 45); yield { pace: 0.45 }; }
      // behind his eyes, as far back as no wall and no fan's way to their place allows (one crowd in five had a fan stop on the lens at 1.3 m)
      h.view('first'); const list = h.fans().fans, eyeAt = (d) => w.by(-d, 0, d > 0.8 ? 1.75 : 2.05);
      const room = (e) => Math.min(...list.map((f) => { const a = [f.x, f.z], b = f.place ? [f.place.x, f.place.z] : a, dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((e[0] - a[0]) * dx + (e[2] - a[1]) * dz) / Math.max(1e-6, dx * dx + dz * dz))); return w.dist([a[0] + dx * t, a[1] + dz * t], e); }));
      const back = [1.3, 1.0, 0.6].find((d) => w.seen(eyeAt(d), w.by(1.2, 0, 1.45)) && room(eyeAt(d)) > 1) ?? 0.6, eye = eyeAt(back);
      w.clear(eye, w.by(0.4, 0, 1.45), 0.5, list.map((f) => f.id)); w.lens(eye, w.by(3, 0, back > 0.8 ? 1.45 : 1.3)); w.ready(); w.note('the lens ' + back + ' m behind his eyes, ' + room(eye).toFixed(2) + ' m from the nearest way');
      for (let f = 0; f < 61; f++) yield { pace: 2 };
      w.note('fans ' + JSON.stringify(h.fans().fans.map((f) => [f.name, f.stage, f.d])));
    } }, note: 'heart eyes, then all of them' },

  // 7 and 8. PHOTOS. Two stills from the fans' side: his own poses on their first two flashes (sunglasses, lapel). Two candidates each. The
  // cut flashes, frames and tilts them. [merge: chad-hair, people-variety]
  { id: 'fn7-photos', ...FN_VERT, car: 'rossini-scarlatta', frames: 4, seed: 3305, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); h.view('third');
      if (!h.fanStage(5)) throw new Error('no place with room for the fans');
      w.track.chad = 'me'; w.lens(w.by(1.3, 0.5, 1.52), w.by(0, 0, 1.6)); w.ready(); yield { skip: 16 };
      w.note('press ' + h.fanPress());
      for (let k = 0; k < 2; k++) {
        for (let i = 0; i < 260 && h.fans().photos <= k; i++) yield { skip: 1, small: true };
        yield { skip: 8, small: true };                                      // the pose eases in
        // inside their arc, on one side for the first and the other for the second, wherever there is most room between them
        const fans = h.fans().fans, spots = [];
        for (let a = 8; a <= 44; a += 4) { const s = (k ? -a : a) / 57.3, p = w.by(Math.cos(s) * 1.3, Math.sin(s) * 1.3, 1.52); spots.push({ p, room: Math.min(...fans.map((f) => w.dist([f.x, f.z], p))) }); }
        spots.sort((p, q) => q.room - p.room); w.lens(spots[0].p, w.by(0, -0.1, 1.6)); w.ready(); w.note('photo ' + (k + 1) + ', nearest fan ' + spots[0].room.toFixed(2) + ' m');
        yield { skip: 2 }; yield {}; yield {};
      }
    } }, note: 'the pictures they take' },

  // 9. PHOTOBOMB. The third photo: the party guest's signature spin, a face at the lens, Chad behind with his hand to
  // his sunglasses. The first spin comes 2.1 s after the room picks its party guest (seeded). Three candidates.
  // [merge: chad-hair, people-variety]
  { id: 'fn7b-bomb', ...FN_VERT, car: 'rossini-scarlatta', frames: 3, seed: 3307, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); yield { skip: 2 };
      const g = w.party(), P = [g.x, g.z]; let best = null;
      for (let k = 0; k < 24; k++) {                                          // Chad 1.3 m behind, the lens 1.1 m before and to one side
        const a = k * Math.PI / 12, d = [Math.sin(a), Math.cos(a)], q = h.go(P[0] - d[0] * 1.3, P[1] - d[1] * 1.3); if (!q) continue;
        const eye = [P[0] + d[0] * 1.1 - d[1] * 0.55, P[1] + d[1] * 1.1 + d[0] * 0.55], room = Math.min(...w.guests().filter((n) => n.id !== g.id).map((n) => w.dist(n.p, eye)));
        if (w.seen(eye, [q.x, q.z]) && (!best || room > best.room)) best = { room, eye, him: [q.x, q.z] };
      }
      w.stand(best.him, best.eye); w.clear(best.eye, best.him, 0.5, [g.id]); w.lens([best.eye[0], 1.62, best.eye[1]], [best.him[0] * 0.6 + P[0] * 0.4, 1.56, best.him[1] * 0.6 + P[1] * 0.4]);
      w.track.chad = 'me'; w.ready(); w.ahead(1.5, () => false); yield { skip: 4 };
      w.note('press ' + h.fanPress());
      const now = () => h.social(0), n0 = now().party.spins;
      for (let i = 0; i < 90 && now().party.spins === n0; i++) yield { skip: 1 };
      for (let i = 0; i < 30; i++) { const q = now().partyAt, want = Math.atan2(best.eye[0] - q.x, best.eye[1] - q.z); if (Math.abs(w.turn(want - q.heading)) < 0.45) break; yield { skip: 1 }; }
      for (let f = 0; f < 3; f++) yield { pace: 0.4 };
    } }, note: 'the party guest is in the picture' },

  // 10. TABLE. The party guest dances up to a talking group: the line, and 1.4 s later one of them puts their hands to
  // their head. The room runs ahead unseen until the guest arrives at two or more people with a side the lens can stand
  // on and see faces from. [merge: people-variety]
  { id: 'fn8a-table', ...FN_VERT, car: 'rossini-scarlatta', frames: 76, seed: 3308, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); yield { skip: 2 }; w.party(); let set = null, best = -9;
      for (let k = 0; k < 60 && !set; k++) {
        const r = w.ahead(60, (q) => q.party.phase === 'crash' && q.party.crashWith.length >= 2); if (!r) break;
        const ids = r.party.crashWith, way = w.headings(), them = w.guests().filter((n) => ids.includes(n.id)), P = [r.partyAt.x, r.partyAt.z];
        const C = [them.reduce((a, n) => a + n.p[0], 0) / them.length, them.reduce((a, n) => a + n.p[1], 0) / them.length], M = [(P[0] + C[0]) / 2, (P[1] + C[1]) / 2]; let fair = null;
        // a tight group only; then the lens: square to them or round toward a shoulder, as near as it can stand with everyone inside the frame
        if (w.dist(P, C) < 2.6 && them.every((n) => w.dist(n.p, C) < 1.7)) for (const D of [2.6, 2.9, 3.2, 3.5, 3.8]) for (const side of [1, -1]) for (const swing of [0, 0.35, 0.6, -0.35]) {
          const a = Math.atan2(C[0] - P[0], C[1] - P[1]) + side * (Math.PI / 2 + swing), eye = [M[0] + Math.sin(a) * D, 1.55, M[1] + Math.cos(a) * D], mid = Math.atan2(M[0] - eye[0], M[1] - eye[2]);
          const wide = Math.max(...[P, ...them.map((n) => n.p)].map((p) => Math.abs(w.turn(Math.atan2(p[0] - eye[0], p[1] - eye[2]) - mid)))); if (wide > 0.33 || !w.seen(eye, M) || !h.go(eye[0], eye[2])) continue;
          const to = (p) => { const l = w.dist(p, eye); return [(eye[0] - p[0]) / l, (eye[2] - p[1]) / l]; };
          // a face shows when it looks toward the lens; they look at the guest, as far round as a neck and shoulders go
          const faces = them.map((n) => { const want = Math.atan2(P[0] - n.p[0], P[1] - n.p[1]), b = way.get(n.id) ?? want, f = b + Math.max(-1.4, Math.min(1.4, w.turn(want - b))), e = to(n.p); return Math.sin(f) * e[0] + Math.cos(f) * e[1]; });
          const score = faces.reduce((x, y) => x + y, 0) / faces.length - (D - 2.6) * 0.15;
          if (Math.min(...them.map((n) => w.dist(n.p, eye))) > 2.1 && (!fair || score > fair.score)) fair = { eye, M, ids, guest: r.partyAt.id, score, D };
        }
        h.go(...w.at(10.9, 1.2)); best = Math.max(best, fair?.score ?? -9); const line = r.party.log.filter((q) => q.kind === 'crash').pop()?.text;
        if (fair && fair.score > 0.3 - Math.max(0, k - 40) * 0.02 && (k > 40 || line === 'You gotta see this!')) { set = { ...fair, line }; break; }   // (one of the game's six; after forty groups, any)
        w.ahead(6, (q) => q.party.phase !== 'crash');
      }
      if (!set) throw new Error('no group with a side to film from: another crowd seed, please (best face score ' + best.toFixed(2) + ')');
      w.clear(set.eye, set.M, 0.6, [...set.ids, set.guest]); w.lens(set.eye, [set.M[0], 1.42, set.M[1]]); w.ready();
      w.track.party = set.guest; w.note('group ' + JSON.stringify(set));
      w.track.them = () => { const who = h.social(0).party.log?.filter((q) => q.kind === 'groan').pop()?.who, all = w.guests(); return (all.find((n) => n.name === who && set.ids.includes(n.id)) ?? all.find((n) => n.id === set.ids[0]))?.p; };   // (who groans)
      yield { skip: 1 };
      for (let f = 0; f < 76; f++) yield {};
    } }, note: 'the party guest and the wrong table' },

  // 11, 13 and 18. YOU, NO REPLY, FROZEN. The party guest dances up to Chad. The game's own talk panel comes up (the guest's line, "Nice moves!" or type your own).
  // Chad does not move. Frames 0 to 60 from the first line; the rest of the waiting is skipped (the cut covers it with
  // Chad's face); frames 61 to 80, on twos, from the moment the guest gives up: "Tough crowd! Okay, I'm out!" (one of the
  // game's two lines for that; the log says which it was; the cut shows its first half). Frames 81 to 86, on twos: the guest through Chad's eyes, for the
  // silence. The panel is moved up and left with CSS, into the safe area. [merge: chad-hair, people-variety; the glass changes the panel's look only]
  { id: 'fn8b-you', ...FN_VERT, car: 'rossini-scarlatta', frames: 87, seed: 3309, settings: FN_CHAD, time: 'night',
    css: '#talkPanel, #talkPanel.on { bottom: 210px !important; left: 32px !important; right: auto !important; width: 440px !important; max-width: 440px !important; transform: none !important; }',
    onfoot: { venue: 'stoppage', hide: '#hud > *:not(#talkPanel), .toast, #toast, #idCard, #chatBox, #fade, [data-passport]', crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); yield { skip: 2 }; w.party();
      // a spot on the open floor with nobody to greet in front of him (a hello would keep the party guest away)
      let ok = null;
      for (const s of [[20.6, 9.0], [17.3, 9.6], [20.9, 12.8], [13.2, 11.2]]) for (let k = 0; k < 12 && !ok; k++) {
        const p = w.at(...s), a = k * Math.PI / 6, busy = w.guests().some((n) => { const d = w.dist(n.p, p); return d < 1.2 || (d < 5.2 && Math.abs(w.turn(Math.atan2(n.p[0] - p[0], n.p[1] - p[1]) - a)) < 0.6); });
        if (!busy && h.go(p[0], p[1])) ok = { p, to: [p[0] + Math.sin(a) * 4, p[1] + Math.cos(a) * 4] };
      }
      if (!ok) throw new Error('no quiet spot'); w.stand(ok.p, ok.to); w.ready(); yield { skip: 4 };
      // the panel prints what the guest says, one of four lines: wait, unseen, for the visit with the bubble's line (a visit every minute or two)
      const line = 'Ayyy! My guy! Watch this move!', said = () => h.social(0).party.log.filter((q) => q.kind === 'you').pop()?.text; let r = null;
      for (let k = 0; k < 14; k++) { r = w.ahead(240, (q) => q.party.phase === 'you'); if (!r || said() === line) break; w.ahead(12, (q) => q.party.phase !== 'you'); }
      if (!r) throw new Error('the party guest never came over'); w.note('the guest says ' + said());
      if (said() !== line) document.getElementById('caption').style.visibility = 'hidden';   // (never two different lines on the screen)
      const P = [r.partyAt.x, r.partyAt.z], C = w.me(); w.face(P);
      const M = [(P[0] + C[0]) / 2, (P[1] + C[1]) / 2], L = w.dist(P, C), D = Math.max(2.4, (L + 1.0) / 0.91), d = [(P[0] - C[0]) / L, (P[1] - C[1]) / L];
      let eye = null; const way = Math.atan2(d[0], d[1]);                     // Chad on the left if the room allows it, the lens on open floor (no table in front)
      for (const floor of [true, false]) for (const side of [-1, 1]) for (const swing of [0, -0.3, 0.3]) {
        if (eye) continue; const a = way + side * (Math.PI / 2 + swing), e = [M[0] + Math.sin(a) * D, 1.55, M[1] + Math.cos(a) * D];
        if (w.seen(e, M) && (!floor || h.go(e[0], e[2]))) eye = e;
      }
      if (!eye) throw new Error('no room for the lens'); h.go(C[0], C[1]); w.face(P); w.clear(eye, M, 0.6, [r.partyAt.id]); w.lens(eye, [M[0], 1.42, M[1]]); w.ready();
      w.track.chad = 'me'; w.track.party = r.partyAt.id; yield { skip: 1 };
      for (let f = 0; f < 61; f++) yield {};
      document.getElementById('talkPanel').style.visibility = 'hidden';       // (it would print the exit line as well)
      const n0 = h.social(0).party.ignored; w.ahead(3.2, (q) => q.party.ignored > n0);
      for (let i = 0; i < 60 && h.social(0).party.ignored === n0; i++) yield { skip: 1, small: true };
      w.note('the guest leaves with ' + h.social(0).party.log.filter((q) => q.kind === 'ignored').pop()?.text);
      for (let f = 0; f < 20; f++) yield { pace: 2 };
      h.view('first'); const q = h.social(0).partyAt; w.lens(w.by(0.04, 0, 1.68), [q.x, 1.58, q.z]); w.ready(); for (let f = 0; f < 6; f++) yield { pace: 2 };
    } }, note: 'no reply' },

  // 14. CHEER. Friday 9:07 PM of the screens' week 51: HBL score at 21:07:26.9 (engine/sim/tv.ts, computed). The floor is
  // full of that side's supporters. Chad stands in the ring of dance light with his back to them; on frame 3 the goal
  // goes in and they all throw their arms up behind him; he touches his sunglasses for them. The lens is over the bar.
  // [merge: chad-hair, people-variety]
  { id: 'fn9a-cheer', ...FN_VERT, car: 'rossini-scarlatta', frames: 39, seed: 3310, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h, from = 21 + (7 * 60 + 26.9 - 0.6) / 3600, v = (u, n, y) => { const p = w.at(u, n); return [p[0], y, p[1]]; };
      w.friday(from); w.stand(w.at(25.35, 6.25), w.at(30, 6.35)); w.track.chad = 'me'; w.supporters('HBL', from);
      const a = [v(27.2, 6.4, 2.3), v(23.5, 6.2, 1.25)], b = [v(27.0, 6.4, 2.22), v(23.5, 6.2, 1.27)];
      w.clear(a[0], w.me(), 0.7); w.lens(...a); w.ready(); yield { skip: 15 };
      for (let f = 0; f < 39; f++) { if (f === 6) w.note('press ' + h.fanPress()); w.push(a, b, f / 38); yield {}; }
    } }, note: 'the whole bar, cheering him' },

  // 15 and 17. SCREEN, and STARE. The same floor and the same goal without Chad. Frames 0 to 8, on twos, before it, from under the big screen:
  // everyone on the floor looks into the lens (the silence; they breathe). Frames 9 to 39 from the front row, 1.2 s after the goal:
  // what they were cheering. [merge: people-variety]
  { id: 'fn9b-screen', ...FN_VERT, car: 'rossini-scarlatta', frames: 40, seed: 3310, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h, from = 21 + (7 * 60 + 26.9 - 1.4) / 3600, v = (u, n, y) => { const p = w.at(u, n); return [p[0], y, p[1]]; };
      w.friday(from); w.stand(w.at(10.9, 1.2), w.at(10.9, 6)); w.supporters('HBL', from); w.note('the screen ' + JSON.stringify(h.tv().featured));
      const stare = [v(27.0, 9.4, 2.0), v(22.6, 6.6, 1.35)], tv = [v(25.35, 7.4, 1.75), v(29.7, 9.65, 2.55)];
      w.clear(stare[0], w.at(25.4, 8.4), 0.35); w.clear(tv[0], w.at(26.6, 8.3), 0.3); w.lens(...stare); w.ready();
      yield { skip: 16 }; for (let f = 0; f < 9; f++) yield { pace: 2 };       // (over 0.27 s before the goal)
      w.lens(...tv); w.ready(); yield { skip: 44 };                           // to 1.2 s after the goal
      for (let f = 0; f < 31; f++) yield {};
    } }, note: 'they are not cheering for him' },

  // 16. SIREN. Claudina Way at the end of dusk, from the far kerb, square to the front: Vega & Vinnie's lit sign across the picture, and one patrol
  // car in full side view going past under it with its bar lit, left to right. It says "siren" with the sound off. Your own car waits down the
  // street, out of the picture; the patrol car starts ahead of it (`back` less than nothing). [merge: neon3 for the street; works in today's build]
  { id: 'fn10-siren', ...FN_VERT, ...FN_CAR, ...FN_DUSK, mode: 'pursuit', street: 'Anaheim: Harbor Blvd', frames: 24, seed: 3311, clock: 2, pace: 0.8,
    at: { city: [-6597, -9306, -2.95], s: 42, v: 0 }, drive: { stand: true }, unit: { back: -37.5, v: 16 },
    rig: { on: 'city', keys: [{ f: 0, at: [-6586.6, 3.2, -9340.8], look: [-6615.8, 2.6, -9343], fov: 54 }, { f: 23, at: [-6586.6, 3.2, -9341.3], look: [-6615.8, 2.6, -9343], fov: 54 }] },
    note: 'one patrol car, outside' },

  // 12, 19 and 20. FACE. Chad's face, still, in the ring of light. Frames 0 to 8 on twos: nothing at all (used twice: his answer to the party guest, and the
  // silence). Frame 9: the press, his hand, the glint; frames 9 to 28 on ones; 29 to 39 on twos. [merge: chad-hair, people-variety]
  { id: 'fn11-face', ...FN_VERT, car: 'rossini-scarlatta', frames: 40, seed: 3312, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(21.2); w.stand(w.at(25.35, 6.25), w.at(30, 6.35)); w.track.chad = 'me';
      const eye = w.by(1.14, -0.3, 1.36), look = w.by(0, -0.15, 1.72); w.clear(eye, w.me(), 0.8); w.lens(eye, look); w.ready(); yield { skip: 16 };
      for (let f = 0; f < 40; f++) { if (f === 9) w.note('press ' + h.fanPress()); yield { pace: f < 9 || f > 28 ? 2 : 1 }; }
    } }, note: 'the deadpan, and the exit' },

  // 21. JOG. The run to the car. The back lot, last light; the lens low by the wheel stop. Chad jogs at it down the side of the Rovente, and on
  // the doors branch the driver's door goes up like a wing as he comes within 2.4 m (car-door-walk.ts HOLD_M). 1.2 times real speed. `stick` moves
  // him through the page's own stepFrames. A Friday: nobody stands in this lane at this hour. [merge: doors for the wing, chad-hair. Without the doors
  // the same picture with the door shut]
  { id: 'fn13-jog', ...FN_VERT, car: 'rossini-scarlatta', frames: 30, seed: 3315, settings: FN_CHAD, time: 'sunset',
    onfoot: { venue: 'stoppage', hide: FN_BARE, run: function* (w) {
      const h = w.h, door = [-6613.88, -9379.98], u = [-0.09, 0.996], from = (m) => [door[0] + u[0] * m, door[1] + u[1] * m], stick = { x: 0, y: 1, run: true };
      w.clock('Fri', 16.6); w.oneChad(); w.stand(from(5.5), from(-2)); w.track.chad = 'me'; w.lens([-6615.6, 1.3, -9385.1], [-6613.3, 1.4, -9378.8]); w.ready(); yield { skip: 20 };
      const y = h.yourCar?.().door; if (y && w.dist([y.x, y.z], door) > 0.4) w.note('press: the car is not where the plan has it, ' + JSON.stringify(y));
      yield { skip: 14, pace: 1.2, stick };                                   // up to speed: 4 m from the door on the first kept frame
      for (let f = 0; f < 30; f++) yield { pace: 1.2, stick };
      w.note('he stops ' + w.dist(w.me(), door).toFixed(2) + ' m from the door');
    } }, note: 'he runs to the car, and the wing goes up for him' },

  // 22. RUN. Shot 1's street, the same orange blossom, the last of the light: from behind, the Rovente whole in one lane and one patrol car whole in the
  // next, 9 m back. In the same lane the unit brakes and drops away; in the next it keeps its distance (both run in the game's own code). 1.5
  // times real speed. [merge: neon3 for the street; the shot works in today's build]
  { id: 'fn12a-run', ...FN_VERT, ...FN_CAR, ...FN_DUSK, mode: 'pursuit', street: 'Anaheim: Harbor Blvd', frames: 31, seed: 3313, clock: 2, pace: 1.5, tiles: [-7910, -9512],
    at: { city: [-7910, -9560, 0], s: 69, lane: 2, v: 16 }, unit: { back: 9, lane: 1, v: 16 },
    rig: { on: 'car', keys: [{ f: 0, at: [-3.0, 2.3, -24], look: [-1.6, 2.6, 4], fov: 38 }, { f: 30, at: [-3.2, 2.2, -22.8], look: [-2.0, 2.55, 4], fov: 38 }] },
    note: 'the getaway, one unit behind him' },
  // 23 and 24. PICTURE. From the front, both cars whole, the patrol car clear beside him with its bar lit; the last frame is the photograph.
  { id: 'fn12b-picture', ...FN_VERT, ...FN_CAR, ...FN_DUSK, mode: 'pursuit', street: 'Anaheim: Harbor Blvd', frames: 31, seed: 3314, clock: 6, pace: 1.5, tiles: [-7910, -9478],
    at: { city: [-7910, -9560, 0], s: 117, lane: 2, v: 16 }, unit: { back: 6.5, lane: 1, v: 16 },
    rig: { on: 'car', keys: [{ f: 0, at: [0.2, 1.5, 11.4], look: [-1.3, 1.2, -4], fov: 46 }, { f: 30, at: [0.2, 1.5, 10.4], look: [-1.3, 1.2, -4], fov: 46 }] },
    note: 'the police want a picture too' },
];
if (typeof PROMO_SHOTS !== 'undefined') PROMO_SHOTS.push(...FRIDAY_NIGHT);   // (capture.mjs reads PROMO_SHOTS)
