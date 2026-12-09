# SMOOTH CORE: the rendering-architecture half of "keep the frame rate high and smooth on High and Ultra" (Fable)

THE OWNER (2026-11-16 ~10:45 PM PT): "how do we make the fps stay high and keep gameplay smooth with high graphics setting
chosen" -> "Behind Vega and Vinnie's". The routine half (the SMOOTH lane: the frame-time governor with its ladder and
floors, the first-run benchmark, the perf overlay) lands first on claude/smooth; build on it (base your worktree on it, or
merge it), and fill the cost-level hooks it leaves. Read PROJECT_OC_TECHNICAL_NOTES.md (rendering, streaming, budgets),
src/game/Game.ts, src/game/world/* (roads, terrain streaming), src/game/env/*, src/preview/* (car materials).

## Build (measure before and after each item; keep every look the same at full quality)

1. SHADOWS: cache static scenery shadows (roads, terrain, buildings, props) and redraw only moving casters each frame,
   or update the scenery map at a lower rate with a stable texel snap; expose quality levels to the governor.
2. HALF-RESOLUTION EFFECTS: ambient occlusion and bloom at half resolution with a bilateral/edge-aware upsample on High
   and Ultra; levels for the governor.
3. FAR LODs: simpler far versions for traffic cars, buildings and roadside props (and people where the venues draw them
   in the game), with distance bands per preset and no visible pop (dither or hysteresis).
4. NO HITCHES: shader/pipeline warm-up during loading (compile every material variant the drive will use, including
   after a preset switch), texture uploads spread across frames, road and terrain mesh building moved to a Web Worker
   (or time-sliced to a per-frame budget) so streaming never costs a long frame; remove per-frame allocations in the hot
   paths (GC pauses), with a heap-churn check.
5. CPU: cap traffic AI/physics work per frame where it spikes; keep the fixed step.

## Prove

npx tsc --noEmit (both configs); npm run build (one owner-test mark); npm test -- --only=boot,render,phone,modes,
venues-trips plus NEW checks: identical-looking frames at full quality before/after (pixel diffs explained), frame-time
p99 and the count of frames over 33 ms during a scripted 2-minute drive with streaming (before/after, same machine, same
load, alternating runs), heap churn per second (before/after), shader warm-up proven by no new program compiles after the
first 5 s of a drive. State plainly that SwiftShader timings are relative only; real-device numbers come from the owner's
phone via the SMOOTH lane's overlay. Log in PROJECT_OC_PROGRESS.md and PROJECT_OC_TECHNICAL_NOTES.md.
