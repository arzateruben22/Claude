// Lumevina Skin School (the rebuild): the flat clips, revised from the original studio (docs/school/motion/scenes.mjs).
//
// Each scene is a shot list plus a page: markup, CSS, an optional setup() that builds repeated elements once, and
// seek(t, st, M, C), which sets everything on screen from time alone (st.i is the current shot, st.lt the seconds
// into it; M is the runtime in motion.js; C the palette). Sizes are in vmin.
//
// The Dec 2026 audit (docs/skin-school/review/CLIPS.md) kept five of the thirty-one flat scenes, each rewritten to
// what the rebuilt lesson and its sources support, and cut the rest. The rules every line here follows: no result
// shown or implied (no wall that seals, no spot that fades, no counter that reaches a day), no schedule or clock
// unless a named source gives it and the clip names that source, Evelyn's instructions shown as hers, invented
// products and weeks labelled as invented, and "Illustration" in every kicker, because every clip simplifies.
//
// Keys: the new lesson the clip plays in. `from`: the old clip it was revised from.

export const PALETTE = { rose: "#f4c9d6", rose2: "#eab9c8", gold: "#e3b48f", green: "#32d74b", red: "#ff7a6b", blue: "#8fd3ff", t2: "#a1a1a6", t3: "#6e6e73" };

export const SCENES = {

  /* ───────── 1-3 The wall, and a week of three changes (was 1-3 "The barrier: bricks and mortar") ───────── */
  "1-3": {
    id: "1-3", from: "1-3", lesson: "1-3", kicker: "Illustration · One change at a time", title: `The wall, and <span class="grad">a week of three changes.</span>`, dur: 26, poster: 18.6,
    shots: [
      { at: 0, name: "wall", cap: "The outermost layer of skin, drawn as a wall: flat skin cells for bricks, fats between them for mortar." },
      { at: 6, name: "wear", cap: "The mortar limits how much water gets out, and how much of what lands on skin gets in. Overusing an exfoliant can damage the wall." },
      { at: 13, name: "week", cap: "An invented week: a new serum on Monday, an exfoliant every night from Wednesday, a new toner on Thursday. On Saturday her usual moisturizer stings." },
      { at: 20, name: "one", cap: "Three changes in four days, and all three are still suspects. One change at a time leaves one new thing to ask about." }
    ],
    css: `
.wallwrap { display: flex; flex-direction: column; justify-content: center; height: 100%; gap: 3vmin; }
.wkwrap { position: absolute; inset: 0; display: none; }
.wall { position: relative; display: grid; grid-template-columns: repeat(8, 1fr); gap: 1.2vmin; padding: 1.2vmin; border-radius: 3.8vmin; background: #eab9c8; max-width: 120vmin; }
.brick { height: 7.2vmin; border-radius: 1vmin; background: #2a1f23; opacity: 0; }
.wall.small .brick { height: 5.4vmin; }
.drop { position: absolute; width: 2.2vmin; height: 2.2vmin; border-radius: 50% 50% 50% 0; background: #8fd3ff; opacity: 0; }
.arrow { position: absolute; width: 0; height: 0; border-left: 1.3vmin solid transparent; border-right: 1.3vmin solid transparent; border-top: 2.6vmin solid #ff7a6b; opacity: 0; }
.legend { display: flex; gap: 2vmin; flex-wrap: wrap; align-items: center; }
.legend .chip { opacity: 0; }
.steps { display: flex; gap: 2vmin; flex-wrap: wrap; }
.step { position: relative; opacity: 0; }
.step .card { display: flex; flex-direction: column; gap: .6vmin; padding: 1.8vmin 2.6vmin; min-width: 26vmin; }
.step b { font-size: 2.2vmin; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #f4c9d6; }
.step span { font-size: 2.7vmin; font-weight: 600; white-space: nowrap; }
.step.sting b { color: #ff7a6b; } .step.sting .card { border-color: rgba(255,122,107,.5); }
.q { position: absolute; top: -3.4vmin; right: -2vmin; width: 5vmin; height: 5vmin; border-radius: 50%; background: #e2b08c; color: #111; display: grid; place-items: center; font-size: 3vmin; font-weight: 800; opacity: 0; }
.onel { font-size: 4vmin; font-weight: 700; letter-spacing: -.02em; opacity: 0; }`,
    html: `
<section class="shot"><div class="wallwrap"><div class="wall" id="wall0"></div><div class="legend"><span class="chip" id="lg1">bricks: skin cells</span><span class="chip" id="lg2" style="border-color:#f7d3de;color:#f7d3de">mortar: fats between them</span></div></div></section>
<section class="shot"><div class="wallwrap"><div class="wall" id="wall1"></div><div class="legend"><span class="chip" id="lg3" style="border-color:#8fd3ff;color:#8fd3ff">more water gets out</span><span class="chip" id="lg4" style="border-color:#ff7a6b;color:#ff7a6b">more of what lands on it gets in</span></div></div></section>
<div class="wkwrap" id="wk"><div class="wallwrap"><div class="wall small" id="wall2"></div>
  <div class="steps">
    <div class="step" id="st1"><div class="card"><b>Monday</b><span>a new serum</span></div><i class="q">?</i></div>
    <div class="step" id="st2"><div class="card"><b>Wednesday</b><span>an exfoliant, nightly</span></div><i class="q">?</i></div>
    <div class="step" id="st3"><div class="card"><b>Thursday</b><span>a new toner</span></div><i class="q">?</i></div>
    <div class="step sting" id="st4"><div class="card"><b>Saturday</b><span>it stings</span></div></div>
  </div>
  <p class="onel" id="one">One change at a time: <span class="grad">one thing to ask about.</span></p>
</div></div>
<section class="shot"></section><section class="shot"></section>`,
    setup: (M) => {
      for (const id of ["wall0", "wall1", "wall2"]) {
        const w = M.$("#" + id);
        w.innerHTML = Array.from({ length: 48 }, () => `<div class="brick"></div>`).join("");
        if (id === "wall1") w.insertAdjacentHTML("beforeend", Array.from({ length: 6 }, () => `<i class="drop"></i><i class="arrow"></i>`).join(""));
      }
    },
    seek: (t, st, M) => {
      const { lt, i } = st, { $, $$, enter, seg, E, set, lerpColor } = M;
      const vm = Math.min(window.innerWidth, window.innerHeight) / 100, ROSE = [234, 185, 200], DULL = [118, 70, 82], GAPS = [5, 11, 18, 26, 33, 41];
      const bricks = (w) => $$(".brick", w);
      const at = (w, el, idx, dy) => { const b = bricks(w)[idx]; el.style.left = (b.offsetLeft + b.offsetWidth / 2 - el.offsetWidth / 2) + "px"; el.style.top = (b.offsetTop + dy) + "px"; };
      const wk = $("#wk"); wk.style.display = i >= 2 ? "block" : "none";
      if (i === 0) {
        const w = $("#wall0");
        bricks(w).forEach((b, k) => enter(b, lt, 0.1 + (k % 8) * 0.07 + Math.floor(k / 8) * 0.32, { y: -30, d: 0.45 }));
        enter($("#lg1"), lt, 3.6, { y: 10 }); enter($("#lg2"), lt, 4.4, { y: 10 });
      } else if (i === 1) {
        const w = $("#wall1"), bs = bricks(w);
        bs.forEach((b) => set(b, { o: 1 }));
        w.style.background = lerpColor(ROSE, DULL, E.out(seg(lt, 0.3, 3.5)));
        GAPS.forEach((g, k) => set(bs[g], { s: 1 - 0.22 * E.out(seg(lt, 0.4 + k * 0.35, 1.2 + k * 0.35)), o: 1 }));
        $$(".drop", w).forEach((d, k) => { const ph = Math.max(0, lt - 1.6 - k * 0.3), cyc = (ph * 0.55 + k * 0.17) % 1; at(w, d, GAPS[k], 0); set(d, { y: -cyc * 11 * vm - 3 * vm, o: ph > 0 ? Math.sin(cyc * Math.PI) : 0, r: -45 }); });
        $$(".arrow", w).forEach((a, k) => { const ph = Math.max(0, lt - 2.2 - k * 0.3), cyc = (ph * 0.5 + k * 0.23) % 1; at(w, a, GAPS[k], -7 * vm); set(a, { y: cyc * 9 * vm, o: ph > 0 ? Math.sin(cyc * Math.PI) : 0 }); });
        enter($("#lg3"), lt, 2.4, { y: 10 }); enter($("#lg4"), lt, 3.2, { y: 10 });
      } else {
        // the revision: the wall stays as it was left (nothing here seals it); the week arrives under it
        const w = $("#wall2"), bs = bricks(w);
        w.style.background = lerpColor(ROSE, DULL, 1);
        bs.forEach((b, k) => set(b, { o: i === 2 ? Math.min(1, seg(lt, 0, 0.5) * 2) : 1, s: GAPS.includes(k) ? 0.78 : 1 }));
        const T = [0.5, 2.0, 3.5, 5.2];
        ["#st1", "#st2", "#st3", "#st4"].forEach((id, k) => { if (i === 2) enter($(id), lt, T[k], { y: 16 }); else set($(id), { o: 1 }); });
        $$(".q").forEach((q, k) => { if (i === 3) enter(q, lt, 0.5 + k * 0.35, { y: 0, s: 0.4, d: 0.45 }); else set(q, { o: 0 }); });
        if (i === 3) enter($("#one"), lt, 2.4, { y: 10 }); else set($("#one"), { o: 0, y: 10 });
      }
    }
  },

  /* ───────── 2-3 Two pictures of "liberally" (was 2-3 "Sunscreen: enough, every day") ───────── */
  "2-3": {
    id: "2-3", from: "2-3", lesson: "2-3", kicker: "Illustration · Reading a sunscreen", title: `“Liberally”: <span class="grad">two pictures of one word.</span>`, dur: 20.5, poster: 11.6,
    shots: [
      { at: 0, name: "label", cap: "A sunscreen's directions say “apply liberally” and stop there. An adverb is not a measure." },
      { at: 6, name: "hers", cap: "Evelyn's picture of it: approximately two finger-lengths for the face and neck, adjusting as needed for coverage." },
      { at: 13, name: "aad", cap: "The American Academy of Dermatology's: at least 1 teaspoon for the face alone. Two pictures of “liberally”, not a dose worked out for you." }
    ],
    css: `
.dirs { display: flex; flex-direction: column; justify-content: center; gap: 3vmin; height: 100%; max-width: 120vmin; }
.panel { border-radius: 3.2vmin; background: #f3ede6; color: #1a1210; padding: 3vmin 3.6vmin; opacity: 0; }
.panel .ph { font-size: 2.4vmin; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; padding-bottom: 1.2vmin; border-bottom: .5vmin solid #1a1210; }
.panel p { margin-top: 1.6vmin; font-size: 3.6vmin; line-height: 1.3; }
.panel mark { background: none; color: inherit; position: relative; isolation: isolate; font-weight: 700; }
.panel mark i { position: absolute; left: -.4vmin; right: -.4vmin; bottom: .1vmin; height: 1.6vmin; background: #e2b08c; z-index: -1; transform: scaleX(0); transform-origin: left; border-radius: .4vmin; }
.panel mark span { position: relative; }
.dirs .lbl { opacity: 0; font-size: 2.9vmin; max-width: 90vmin; }
.fingers { display: flex; align-items: center; gap: 7vmin; height: 100%; }
.hand { display: flex; gap: 2.4vmin; align-items: flex-end; flex: 0 0 auto; }
.finger { position: relative; width: 9vmin; height: 44vmin; border-radius: 4.5vmin 4.5vmin 2vmin 2vmin; background: #2a1f23; border: 2px solid rgba(255,255,255,.12); overflow: hidden; }
.finger.short { height: 38vmin; }
.cream { position: absolute; left: 2.2vmin; right: 2.2vmin; bottom: 1.6vmin; height: 0; border-radius: 999px; background: linear-gradient(#fff6ee, #f1dccb); box-shadow: 0 0 2vmin rgba(255,240,225,.5); }
.ftxt { display: flex; flex-direction: column; gap: 1.2vmin; max-width: 66vmin; }
.ftxt .who { font-size: 2.4vmin; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #f4c9d6; opacity: 0; }
.ftxt .big, .ftxt .lbl { opacity: 0; } .ftxt .lbl { font-size: 2.8vmin; }`,
    html: `
<section class="shot"><div class="dirs">
  <div class="panel" id="panel"><div class="ph">Directions</div><p><mark><i id="hl"></i><span>apply liberally</span></mark> 15 minutes before sun exposure</p></div>
  <p class="lbl" id="d-lbl">The whole of what the label says about amount. The number on the front was earned at a fixed amount nobody can measure at a mirror.</p>
</div></section>
<section class="shot"><div class="fingers"><div class="hand"><div class="finger"><div class="cream" id="c1"></div></div><div class="finger short"><div class="cream" id="c2"></div></div></div>
  <div class="ftxt"><p class="who" id="w1">Evelyn's picture</p><p class="big" id="f1-big">Two finger-lengths.</p><p class="lbl" id="f1-lbl">For the face and neck, adjusting as needed for coverage.</p></div></div></section>
<section class="shot"><div class="fingers"><div class="hand"><div class="finger"><div class="cream" id="c3"></div></div><div class="finger short"><div class="cream" id="c4"></div></div></div>
  <div class="ftxt"><p class="who" id="w2">The AAD's picture</p><p class="big" id="f2-big">At least 1 teaspoon.</p><p class="lbl" id="f2-lbl">For the face alone: about the length of the index and middle fingers. Your own sunscreen's directions come first.</p></div></div></section>`,
    seek: (t, st, M) => {
      const { lt, i } = st, { $, enter, seg, E } = M;
      if (i === 0) {
        enter($("#panel"), lt, 0.3, { y: 16 });
        $("#hl").style.transform = "scaleX(" + E.out(seg(lt, 1.6, 2.6)) + ")";
        enter($("#d-lbl"), lt, 3.0, { y: 12 });
      } else if (i === 1) {
        $("#c1").style.height = (86 * E.inout(seg(lt, 0.4, 2.6))) + "%";
        $("#c2").style.height = (84 * E.inout(seg(lt, 2.0, 4.2))) + "%";
        enter($("#w1"), lt, 0.6, { y: 10 }); enter($("#f1-big"), lt, 4.2, { y: 14 }); enter($("#f1-lbl"), lt, 4.8, { y: 14 });
      } else {
        $("#c3").style.height = (86 * E.inout(seg(lt, 0.4, 2.6))) + "%";
        $("#c4").style.height = (84 * E.inout(seg(lt, 2.0, 4.2))) + "%";
        enter($("#w2"), lt, 0.6, { y: 10 }); enter($("#f2-big"), lt, 4.2, { y: 14 }); enter($("#f2-lbl"), lt, 4.8, { y: 14 });
      }
    }
  },

  /* ───────── 3-1 The list ranks, it doesn't measure (was 3-1 "The front is marketing. The back is the truth.") ───────── */
  "3-1": {
    id: "3-1", from: "3-1", lesson: "3-1", kicker: "Illustration · Reading an ingredient list", title: `The list ranks. <span class="grad">It doesn't measure.</span>`, dur: 21, poster: 18.2,
    shots: [
      { at: 0, name: "front", cap: "An invented serum. The front is worded by its maker. The ingredient list on the back follows US rules." },
      { at: 7, name: "order", cap: "Most first, by US rules. At 1% or less, any order, and nothing on the label shows where that line falls." },
      { at: 14, name: "after", cap: "Position is not a percentage. In FDA's own example, an ingredient printed after fragrance is there at five times the amount." }
    ],
    css: `
.lab { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 4vmin; z-index: 1; }
.bottle { position: relative; width: 50vmin; height: 64vmin; border-radius: 4vmin; background: #16161a; border: 1px solid rgba(255,255,255,.14); box-shadow: 0 3vmin 8vmin rgba(0,0,0,.5); overflow: hidden; }
.bottle .cap { position: absolute; left: 50%; top: -2.6vmin; width: 14vmin; height: 5vmin; margin-left: -7vmin; border-radius: 1.9vmin; background: #2a2a2e; }
.front, .back { position: absolute; inset: 0; padding: 5vmin 4vmin 3vmin; display: flex; flex-direction: column; }
.front { align-items: center; text-align: center; justify-content: center; gap: 1.6vmin; }
.front .name { font-size: 5.6vmin; font-weight: 750; letter-spacing: -.02em; line-height: 1; }
.front .sub { font-size: 2.4vmin; color: #a1a1a6; }
.claims { display: flex; flex-wrap: wrap; justify-content: center; gap: 1vmin; margin-top: 2vmin; }
.claims span { position: relative; padding: 1vmin 1.8vmin; border-radius: 999px; background: rgba(244,201,214,.14); border: 1px solid rgba(244,201,214,.4); color: #f4c9d6; font-size: 2.5vmin; font-weight: 600; }
.maker { margin-top: 2.4vmin; font-size: 2.3vmin; color: #a1a1a6; font-weight: 600; opacity: 0; }
.back { opacity: 0; }
.back .h { font-size: 2.1vmin; letter-spacing: .12em; text-transform: uppercase; color: #a1a1a6; margin-bottom: 1.4vmin; }
.ing { list-style: none; margin: 0; padding: 0; display: grid; gap: .5vmin; counter-reset: ing; }
.ing li { position: relative; display: flex; align-items: center; gap: 1.2vmin; font-size: 2.5vmin; line-height: 1.15; padding: .5vmin 1vmin; white-space: nowrap; border-radius: 1vmin; background: transparent; }
.ing li::before { counter-increment: ing; content: counter(ing); width: 3vmin; font-size: 1.9vmin; color: #6e6e73; font-variant-numeric: tabular-nums; }
.ing li.top { background: rgba(244,201,214,.12); }
.ing li.frag { background: rgba(255,122,107,.16); }
.ing li.star { background: rgba(226,176,140,.18); }
.ing li .pct { margin-left: auto; font-size: 1.9vmin; color: #a1a1a6; }
.side { width: 50vmin; display: grid; gap: 2vmin; align-content: center; }
.pill { padding: 1.8vmin 2.4vmin; border-radius: 3.2vmin; background: #1a1416; border: 1px solid rgba(255,255,255,.12); font-size: 2.9vmin; line-height: 1.3; opacity: 0; }
.pill b { color: #f4c9d6; } .pill.warn b { color: #ff7a6b; } .pill.good b { color: #e2b08c; }`,
    html: `
<div class="lab" id="lab">
  <div class="bottle" id="bottle"><div class="cap"></div>
    <div class="front" id="front"><div class="name">Daily Serum</div><div class="sub">with niacinamide</div>
      <div class="claims"><span>new formula</span><span>gentle</span><span>lightweight</span></div>
      <div class="maker" id="maker">invented for this clip · the maker's words</div></div>
    <div class="back" id="back"><div class="h">Ingredients</div>
      <ul class="ing" id="ing">
        <li>Water (Aqua)</li><li>Glycerin</li><li>Caprylic/Capric Triglyceride</li><li>Cetearyl Alcohol</li><li>Butylene Glycol</li>
        <li>Dimethicone</li><li>Phenoxyethanol<span class="pct" id="pct1">1% here?</span></li>
        <li id="frag">Fragrance (Parfum)</li><li id="star">Niacinamide</li><li>Tocopherol</li><li>Citric Acid</li>
      </ul></div>
  </div>
  <div class="side">
    <div class="pill" id="p-most"><b>Most first.</b> An order inside this one bottle, with no amounts printed.</div>
    <div class="pill" id="p-one"><b>At 1% or less</b>, any order. Nothing marks where that starts.</div>
    <div class="pill warn" id="p-frag"><b>Fragrance</b> has no fixed place in a list and no fixed amount.</div>
    <div class="pill good" id="p-star"><b>Niacinamide, after it:</b> under 1% or over? The list can't say. The maker can be asked.</div>
  </div>
</div>
<section class="shot"></section><section class="shot"></section><section class="shot"></section>`,
    seek: (t, st, M) => {
      const { lt, i } = st, { $, $$, enter, seg, E, set } = M;
      set($("#lab"), { o: Math.min(1, seg(t, 0, 0.6) * 1.5), y: 10 * (1 - E.out(seg(t, 0, 0.6))) });
      const flipAt = 4.6;                                           // the bottle turns around at the end of shot 0
      const flip = i === 0 ? E.inout(seg(lt, flipAt, flipAt + 1.4)) : 1;
      const sx = Math.abs(Math.cos(flip * Math.PI));
      $("#bottle").style.transform = "scaleX(" + Math.max(0.04, sx) + ")";
      const showBack = flip >= 0.5;
      $("#front").style.opacity = showBack ? 0 : 1; $("#back").style.opacity = showBack ? 1 : 0;
      if (i === 0) {
        $$(".claims span").forEach((c, k) => enter(c, lt, 0.4 + k * 0.25, { y: 8 }));
        enter($("#maker"), lt, 2.2, { y: 6 });
      }
      // the list: the rows light from the top (most first), a question where 1% might fall, the rows after it trade
      // places (any order), then the fragrance and the ingredient after it
      const rows = $$("#ing li");
      const rowH = rows[1].offsetTop - rows[0].offsetTop;
      rows.forEach((r, k) => {
        r.classList.toggle("top", k < 7 && (i > 1 || (i === 1 && lt > 0.5 + k * 0.22)));
        r.classList.toggle("frag", r.id === "frag" && i === 2 && lt > 0.6);
        r.classList.toggle("star", r.id === "star" && i === 2 && lt > 2.2);
        r.style.opacity = i === 0 ? (showBack ? 1 : 0) : 1;
        let dy = 0;
        if (i === 1 && k >= 7) { const p = E.inout(seg(lt, 4.6, 5.8)), q = E.inout(seg(lt, 5.9, 6.9)); dy = k === 7 ? 3 * rowH * (p - q) : -rowH * (p - q); }
        set(r, { y: dy });
      });
      $("#pct1").style.opacity = i >= 1 ? seg(i === 1 ? lt : 9, 2.4, 3.0) : 0;
      $$(".pill").forEach((p) => { if (!(i === 1 && (p.id === "p-most" || p.id === "p-one")) && !(i === 2 && (p.id === "p-frag" || p.id === "p-star"))) set(p, { o: 0, y: 10 }); });
      if (i === 1) { enter($("#p-most"), lt, 1.4, { y: 10 }); enter($("#p-one"), lt, 3.4, { y: 10 }); }
      if (i === 2) { enter($("#p-frag"), lt, 0.8, { y: 10 }); enter($("#p-star"), lt, 2.6, { y: 10 }); }
    }
  },

  /* ───────── 6-1 When the box outranks the order (was 6-1 "The order of things, morning and night") ───────── */
  "6-1": {
    id: "6-1", from: "6-1", lesson: "6-1", kicker: "Illustration · A fictional counter", title: `Thin to thick, <span class="grad">until a box says otherwise.</span>`, dur: 22, poster: 14.5,
    shots: [
      { at: 0, name: "texture", cap: "Evelyn's default order: thin to thick. By texture alone, these five invented products would line up like this." },
      { at: 8, name: "boxes", cap: "Two boxes say where they go. The clay mask: apply to clean skin, rinse off. The spot gel: the last step. Their directions win." },
      { at: 16, name: "one", cap: "Only the moisturizer kept its place by texture alone. Your own boxes may say something else, and they win too." }
    ],
    css: `
.row6 { position: absolute; inset: 0; display: flex; align-items: flex-end; gap: 2vmin; padding-bottom: 5vmin; }
.tile { position: relative; flex: 1; border-radius: 3.2vmin; background: #1a1416; border: 1px solid rgba(255,255,255,.12); display: flex; flex-direction: column; justify-content: flex-end; padding: 1.8vmin; opacity: 0; min-width: 0; }
.tile b { font-size: 2.7vmin; font-weight: 650; line-height: 1.15; } .tile span { font-size: 2.1vmin; color: #8e8e93; margin-top: .6vmin; }
.tile.hl { border-color: #f4c9d6; box-shadow: 0 0 0 .4vmin rgba(244,201,214,.35); }
.badge { position: absolute; top: -2.4vmin; left: 1.4vmin; right: 1.4vmin; padding: .8vmin 1.4vmin; border-radius: 1.6vmin; background: #e2b08c; color: #111; font-size: 2vmin; font-weight: 700; line-height: 1.2; opacity: 0; }
.arrowline { position: absolute; left: 0; right: 0; bottom: 0; display: flex; justify-content: space-between; font-size: 2.2vmin; color: #a1a1a6; opacity: 0; }`,
    html: `
<div class="row6" id="row">
  <div class="tile"><b>Gel cleanser</b><span>rinsed off</span></div>
  <div class="tile"><b>Hydrating toner</b><span>thin</span></div>
  <div class="tile" id="spot"><b>Spot gel</b><span>thin, clear</span><em class="badge" id="bd-spot">box: “the last step”</em></div>
  <div class="tile" id="moist"><b>Moisturizer</b><span>cream · box: nothing on order</span></div>
  <div class="tile" id="mask"><b>Clay mask</b><span>the thickest</span><em class="badge" id="bd-mask">box: “apply to clean skin, rinse off”</em></div>
  <div class="arrowline" id="arrow"><span>thin</span><span>→ thick</span></div>
</div>
<section class="shot"></section><section class="shot"></section><section class="shot"></section>`,
    setup: (M) => { M.$$("#row .tile").forEach((t, k) => { t.style.height = (40 + 12 * k) + "%"; }); },
    seek: (t, st, M) => {
      const { lt, i } = st, { $, $$, enter, seg, E, set } = M;
      // where each tile (in texture order: cleanser, toner, spot gel, moisturizer, mask) starts, and where the boxes send it
      const START = [2, 0, 4, 1, 3], BOXES = [0, 2, 4, 3, 1];
      const tiles = $$("#row .tile"), step = tiles[0].offsetWidth + 2 * Math.min(window.innerWidth, window.innerHeight) / 100;
      tiles.forEach((tile, k) => {
        const shuffle = i === 0 ? E.inout(seg(lt, 0.5 + k * 0.08, 1.9 + k * 0.08)) : 1;
        const byBox = i === 0 ? 0 : i === 1 ? E.inout(seg(lt, 3.2 + (k === 4 ? 0 : 1.2), 4.6 + (k === 4 ? 0 : 1.2))) : 1;
        const pos = (START[k] - k) * (1 - shuffle) + (BOXES[k] - k) * byBox;
        set(tile, { x: pos * step, y: i === 1 && (k === 2 || k === 4) ? -Math.sin(Math.PI * byBox) * step / 14 : 0, o: Math.min(1, seg(t, 0.1, 0.5) * 1.5) });
      });
      if (i === 0) enter($("#arrow"), lt, 2.6, { y: 8 }); else set($("#arrow"), { o: i === 1 ? 1 - seg(lt, 0.2, 0.8) : 0 });
      if (i === 1) { enter($("#bd-mask"), lt, 1.0, { y: 0, s: 0.5, d: 0.5 }); enter($("#bd-spot"), lt, 2.2, { y: 0, s: 0.5, d: 0.5 }); }
      else { set($("#bd-mask"), { o: i > 1 ? 1 : 0 }); set($("#bd-spot"), { o: i > 1 ? 1 : 0 }); }
      $("#moist").classList.toggle("hl", i === 2 && lt > 0.8);
    }
  },

  /* ───────── 13-1 A grain of rice, and a range (was 13-1 "A quarter inch: a grain of rice") ───────── */
  "13-1": {
    id: "13-1", from: "13-1", lesson: "13-1", kicker: "Illustration · Before a wax", title: `A grain of rice, <span class="grad">and what else to ask.</span>`, dur: 21, poster: 12.5,
    shots: [
      { at: 0, name: "rice", cap: "Evelyn asks her own clients for about a quarter inch, the length of a grain of rice. Too short, she says, and the wax can't grip it." },
      { at: 7, name: "range", cap: "The American Academy of Dermatology's range for waxing at home runs from a quarter inch to three-quarters. Another studio may want something else." },
      { at: 14, name: "ask", cap: "So ask the person waxing you what length they want, and tell them what goes on that skin, a retinol serum included." }
    ],
    css: `
.wx { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center; gap: 4vmin; }
.ruler { position: relative; height: 26vmin; border-radius: 3.2vmin; background: #1a1416; border: 1px solid rgba(255,255,255,.12); overflow: hidden; }
.ruler .line { position: absolute; left: 6vmin; right: 6vmin; top: 12.8vmin; height: .6vmin; background: #2a2a2d; border-radius: 1vmin; }
.ruler .tk { position: absolute; top: 9.6vmin; width: .4vmin; height: 3.8vmin; background: #6e6e73; }
.ruler .tl { position: absolute; top: 14.6vmin; font-size: 2.7vmin; color: #8e8e93; transform: translateX(-50%); }
.ruler .hair { position: absolute; left: 6vmin; top: 5.4vmin; height: 5vmin; width: 0; border-radius: 1vmin; background: linear-gradient(90deg, #f4c9d6, #e2b08c); }
.ruler .rice { position: absolute; top: 1.6vmin; padding: .7vmin 1.6vmin; border-radius: 999px; background: #e2b08c; color: #1a1210; font-size: 2.5vmin; font-weight: 700; white-space: nowrap; transform: translateX(-50%); opacity: 0; }
.ruler .zone { position: absolute; top: 4.4vmin; height: 7vmin; border-radius: 1vmin; border: .3vmin solid #eab9c8; background: rgba(244,201,214,.18); opacity: 0; }
.ruler .band { position: absolute; top: 3.6vmin; height: 8.6vmin; border-radius: 1.2vmin; border: .3vmin dashed #8fd3ff; background: rgba(143,211,255,.08); opacity: 0; }
.ruler .zl { position: absolute; top: 19.6vmin; font-size: 2.6vmin; font-weight: 650; white-space: nowrap; opacity: 0; }
.ruler .zl.hers { left: 6vmin; color: #f4c9d6; } .ruler .zl.aad { right: 6vmin; color: #8fd3ff; }
.asks { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 2vmin; }
.ask { border-radius: 3.2vmin; background: #1a1416; border: 1px solid rgba(255,255,255,.12); padding: 2.4vmin 2.8vmin; opacity: 0; }
.ask b { display: block; font-size: 2.2vmin; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #f4c9d6; } .ask span { display: block; font-size: 2.8vmin; margin-top: .8vmin; line-height: 1.3; }`,
    html: `
<div class="wx">
  <div class="ruler" id="ruler"><div class="line"></div>
    ${[0, 1, 2, 3, 4].map((k) => `<i class="tk" style="left:calc(6vmin + ${k} * 22%)"></i><span class="tl" style="left:calc(6vmin + ${k} * 22%)">${k === 0 ? "0" : ["¼", "½", "¾", "1"][k - 1] + "″"}</span>`).join("")}
    <div class="band" id="band" style="left:calc(6vmin + 0.94 * 22%);width:calc(2.12 * 22%)"></div>
    <div class="hair" id="hair"></div><span class="rice" id="rice">a grain of rice</span>
    <div class="zone" id="zone" style="left:calc(6vmin + 0.8 * 22%);width:calc(0.4 * 22%)"></div>
    <span class="zl hers" id="zl">about ¼ inch: what Evelyn asks of her clients</span><span class="zl aad" id="zl2">¼ to ¾ inch: the AAD's range, for home waxing</span>
  </div>
  <div class="asks" id="asks">
    <div class="ask" id="a1"><b>Ask</b><span>What length do you want? May I trim first?</span></div>
    <div class="ask" id="a2"><b>Tell</b><span>Everything that goes on that skin, a retinol serum included.</span></div>
    <div class="ask" id="a3"><b>Hers, to her clients</b><span>“No shaving, please.”</span></div>
  </div>
</div>
<section class="shot"></section><section class="shot"></section><section class="shot"></section>`,
    seek: (t, st, M) => {
      const { lt, i } = st, { $, enter, seg, E, set } = M;
      set($("#ruler"), { o: Math.min(1, seg(t, 0, 0.6) * 1.5), y: 10 * (1 - E.out(seg(t, 0, 0.6))) });
      // the hair grows to a quarter inch in shot 0 (one tick is a quarter inch), on to three-quarters in shot 1
      const grow = i === 0 ? E.out(seg(lt, 0.8, 3.6)) : i === 1 ? 1 + 2 * E.inout(seg(lt, 0.8, 4.2)) : 3;
      const hairW = 22 * grow;
      $("#hair").style.width = hairW + "%";
      const rice = $("#rice"); rice.style.left = "calc(6vmin + " + 22 + "%)";
      if (i === 0) enter(rice, lt, 2.4, { y: 6 }); else set(rice, { o: 1 });
      if (i === 0) { enter($("#zone"), lt, 3.8, { y: 0, s: 0.8, d: 0.5 }); enter($("#zl"), lt, 4.2, { y: 6 }); } else { set($("#zone"), { o: 1 }); set($("#zl"), { o: 1 }); }
      if (i === 1) { enter($("#band"), lt, 2.6, { y: 0, s: 0.9, d: 0.6 }); enter($("#zl2"), lt, 3.6, { y: 6 }); } else { set($("#band"), { o: i > 1 ? 1 : 0 }); set($("#zl2"), { o: i > 1 ? 1 : 0 }); }
      $("#asks").style.display = i === 2 ? "" : "none";
      if (i === 2) { enter($("#a1"), lt, 0.4, { y: 12 }); enter($("#a2"), lt, 1.8, { y: 12 }); enter($("#a3"), lt, 3.2, { y: 12 }); }
      set($("#ruler"), { o: 1, s: i < 2 ? 1 : 0.92, y: i < 2 ? 0 : -4 });
    }
  }
};
