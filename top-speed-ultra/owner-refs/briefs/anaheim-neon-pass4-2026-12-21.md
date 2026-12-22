# Neon Anaheim, pass 4 (2026-12-21, 5:57 PM PT)

## The owner's words

- "we need those neon buildings more HD and more GOATED ... every part of someone driving should feel like wtf is this that
  im witnessing live in 4k and be amazed by the driving and personal experience of cruising though anaheim"
- "make it as close as to the reference images, nothing less than i WONT ACCEPT!!!" and, on a third pass, "Yes closer to my
  reference".

The references: the owner's two images named in `owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md` (on branch
`claude/anaheim-neon3-2026-12-21`) and in DECISIONS.

## Where pass 3 left it (the session looked at every final picture)

Better: shopfronts with awnings and lit doors, real palms, people on the pavements, the phone's wet road clean again.
Budgets, transitions and the venue checks pass. Still short, in the order a player notices:

1. **People look like cyan ghosts up close** (`final-plaza-night-rain-ultra.jpg`, right edge; `final-lincoln-night-ultra.jpg`,
   the pale figures): the sign's colour paints the whole body.
2. **Shade trees look like balloons** (`final-lincoln-night-ultra.jpg` at 990,190; `final-plaza-night-rain-ultra.jpg` top
   right): smooth faceted lumps on a stick.
3. **Reflections are hard bars**, not long soft streaks; nothing meets its own reflection at the foot.
4. **Lincoln's left side is open lawn and sky**; the reference is wall to wall, with towers close behind.
5. **By day** the walls are plain and the glass is grey.

## What to do

**Step 1, before anything else: the two eyesores.** One commit, ready to merge on its own.

- **People:** clothes keep their own colours. The nearest sign only edges them: a rim on the side that faces it, soft, at
  most about a third of the body's brightness, falling off with distance; the lamp's warm light on hair and shoulders. Faces
  up close (eyes, mouth) from the cast's own face style; hands and shoes darker than sleeves. Wet clothes a little darker in
  rain. Within 20 m they must look like the game's own blocky people, not statues.
- **Trees:** foliage, not lumps: clusters of small leaves with sky showing through, a dark inside and lit tips, a trunk that
  splits. A small leaf texture made in code is allowed (one, shared, alpha-tested, 256 px at most). Neon tints the side that
  faces it, never the whole tree. Retro gets its own stepped version.

**Step 2: the wet road.** Long, soft, broken streaks: sharp where an object meets the ground, wider and softer with height
and distance; bent by the road's texture and by puddle edges; every sign, lit window, shopfront, lamp and person meets its own
reflection. This is the reference's signature. If it needs the height of what is reflected, find the cheapest way that keeps
the phone budget (for example height in the target's alpha for the lit materials only).

**Step 3: wall to wall.** Where a named street has lots or lawn along it, line it: lit kiosks, food stalls, sign pylons,
LED fences, hoardings, bus shelters, a second row of taller lit blocks behind. Fictional fronts, our own brands, nothing on
the real venues' ground or in a driveway's sight line. Towers nearer and taller at the ends of the views.

**Step 4: day and sunset.** Coloured glass that takes the sky, two or three wall materials a block, deep shop shade,
printed sign faces, warm rim light at sunset.

## Limits

Pass 3's budgets stand (its brief, section "Budget"): phone Ultra peak at most 325 MB on the freeway overlap, Retro never a
render target, nothing allocated while driving, the tile window under its assert, `stream()` measured and within 1.25 of pass
2. No collider, route or driveway changes. No real brands. Lumevina nowhere.

## Proof

The same twelve spots and sizes as pass 3, plus one new: a person and a tree within 6 m of the camera, by night in rain and by
day. Beside each: pass 3's final. The session judges them against the reference. Tests as in pass 3, with the street detail
proof (x1.6) kept as it is and `anaheim-park` re-run when the machine is quiet.
