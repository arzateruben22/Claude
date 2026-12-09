# SMOOTH: keep the frame rate high and gameplay smooth on High and Ultra (the owner, 2026-11-16 ~10:45 PM PT)

THE OWNER: "how do we make the fps stay high and keep gameplay smooth with high graphics setting chosen" -> queued "behind
Vega and Vinnie's". TODAY (read first): src/game/settings.ts (QUALITY presets low/medium/high/ultra: renderScale,
maxPixelRatio, shadows, post, bloom, ao, msaa, drawDistance, props, texture; `adaptive: true` by default) and Game.ts
(~line 1887: the adaptive step only scales resolution: frameAvg > 20 ms -> renderScale - 0.08 down to 0.5; < 14.5 ms ->
+0.05 up to the preset), PROJECT_OC_TECHNICAL_NOTES.md (rendering, budgets, the suite's perf notes: SwiftShader here is
software and says nothing about real GPUs).

This lane is the ROUTINE part (Opus). A separate Fable lane (SMOOTH CORE) does the rendering-architecture part: shadow
caching/update rates, half-resolution effects, far LODs, shader warm-up, worker-built streaming, per-frame allocation
removal. Do NOT do those here; leave clean hooks for them (each effect exposes a cost level the governor can set).

## Build

1. A FRAME-TIME GOVERNOR replacing the resolution-only step (keep `adaptive` as its switch): a target of 60 fps
   (16.7 ms), or a steady 30 where the device can't hold 60 (decided by the benchmark below or after sustained misses);
   measured over a rolling window with hysteresis (no flip-flopping: step down after ~1 s over budget, step up after ~4 s
   with 25 % headroom, one step at a time). The step-down LADDER (costliest first, smallest visible loss first): ambient
   occlusion off -> shadow map size down one step -> MSAA off (FXAA or none) -> bloom off -> draw distance -20 % ->
   props density -25 % -> traffic density one step -> render scale down (FLOOR: 0.75 on High/Ultra, 0.5 on Low/Medium);
   step-up in reverse. The preset the player chose stays the label; the governor's current level shows as e.g.
   "Ultra · auto" in Settings and the perf overlay. Reduced-motion and the Retro look unaffected. No per-frame allocation.
2. A FIRST-RUN BENCHMARK (about 5 s, on the loading/garage screen, skippable, re-runnable from Settings): renders a
   representative freeway scene at each preset and picks the starting preset and render scale the device holds at its
   target; saved per device; the player's own choice always wins.
3. A PERF OVERLAY (Settings > "Show performance", off by default; also via `?perf`): fps, 1 % low, a small frame-time
   graph, draw calls, triangles, the governor's current level and its last action ("AO off: frame 22 ms"). Honest: it
   shows measured numbers only.
4. Frame pacing basics that are routine: cap rendering to the display's refresh (requestAnimationFrame only, no extra
   loops), make sure physics runs on the fixed step with render interpolation (check; fix only if missing), pause the
   governor while paused/hidden.

## Prove

npx tsc --noEmit (both configs); npm run build (one owner-test mark); npm test -- --only=boot,render,phone,modes plus NEW
checks: the governor steps down in the ladder order under a simulated slow frame (inject artificial frame cost via a
test hook) and steps back up with headroom, never below the floors, no oscillation over 60 s; the benchmark completes
and saves a pick, the player's choice overrides it; the overlay shows and hides; "Ultra · auto" label; no per-frame
allocation from the governor (heap check). Frames: the overlay on the phone (390x844 phone viewport copy, DPR 3) and
1280x720; Settings with the label. Log in PROJECT_OC_PROGRESS.md and PROJECT_OC_TECHNICAL_NOTES.md (the ladder, the
floors, the hooks the SMOOTH CORE lane fills).
