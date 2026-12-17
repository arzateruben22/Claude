# Brief: futuristic Anaheim, neon buildings, signs and wet streets (owner, 2026-12-16 ~3:17 PM PT)

**Owner's words:** "Yes like incorporate futuristic cyberpunk looking buildings and signs throughout Anaheim"
(DECISIONS.md, "futuristic Anaheim"), a yes to the wet-road neon night look offered after the "62-minute game" reel.
Mood references only: `images/reference-2026-12-16/reel-62-minute-game-*.jpg` (wet asphalt reflecting neon, glowing
signs, layered towers, fog). Nothing is copied from that demo or any other game: no names, signs, art or layouts.

Branch `claude/anaheim-cyberpunk-2026-12-16` (from `claude/pursuit-one`). Frames and their README:
`control/gfx/anaheim-cyberpunk/`. Triage: Opus-class (content, materials, signs in the existing batched street
mesh). A real screen-space reflection pass would be Fable-class and is not part of this.

## The look

| | Day | Dusk (sunset) | Night |
| --- | --- | --- | --- |
| Buildings | dark glass and metal curtain walls (obsidian, graphite, gunmetal) beside liquid-silver, platinum and ice-blue panels; coloured trims read as painted metal; glass catches the sky at a grazing angle | the neon trims and signs start to glow (about 60 %), windows come on | neon edges, floor bands and parapets at full glow; varied lit windows (warm and cool-white offices); rooftop beacons blink red |
| Signs | plain paint: lit by the sun like any surface, a faint self-glow only | glowing | emissive; a few flicker, one arrow blinks, one strip scrolls (off with reduced motion) |
| Streets | as today | asphalt darker and glossy, colour streaks from signs and lamps begin | freshly wet: darker asphalt, a glossy sheen toward the horizon, soft vertical streaks of the signs' and lamps' colours on the road |
| Rain | the streets look wet by day too (darker, glossy); no streaks by day | as dusk | the same as a dry night: the wet look is max(night, rain), never added, so the two never double up |

**Ultra:** the curtain glass and its sky sheen, neon at an HDR level that blooms softly through the existing bloom
(threshold stays 0.85, strength 0.3: road signs, mirrors and the HUD stay readable), the wet sheen and smooth streaks.

**Retro Low:** the same buildings, trims and signs through the Retro style's toon shading and palette (flat-shaded,
hard edges, bright neon trims in the Retro Arcade colours where the neon uses cyan, magenta, electric purple and
amber), a hard-edged sheen band and flat, stepped streaks. No bloom (Retro has none). Same geometry, so no added cost
beyond the few faces.

## Buildings (every district lot keeps its extract footprint, orientation and height)

`src/game/anaheim/Cyber.ts` decides one deterministic look per building from its seed (the extract's position):
- **Facade:** a cyber palette per district replaces brick, stucco and concrete (downtown: obsidian, graphite, bronze
  metal and platinum; resort: platinum, silver, ice blue and pearl; elsewhere: gunmetal, silver and ice blue). Some
  walls are marked curtain glass (paving code 6): procedural spandrel and mullion lines and a sky sheen in the shader,
  no texture.
- **Neon edge light** (paving codes 1-2): vertical corner tubes, floor bands on the street face, a parapet line, in
  cyan `#00E5FF`, magenta `#FF2BD6`, electric purple `#9A4DFF`, amber `#FFA733`, mint `#5CF2D0` or ice `#8BD6FF`;
  about two buildings in three, never all the same colour; a few tubes flicker.
- **Lit windows at night:** five deterministic patterns (scattered offices, horizontal bands, a few full-lit floors,
  mostly lit, mostly dark); some bays burn cool white instead of warm (a per-bay hash on the existing glazing).
- **Rooftop crowns** on tall buildings (14 m and up): antenna masts with blinking red beacons (code 3), halo rings,
  stepped setbacks with neon edges, rooftop sign frames (codes 4-5). They are the first thing dropped (collapsed in
  the vertex shader) when the frame governor steps down.
- **Low buildings and shops:** glowing canopy lips under the awnings, blade signs, some rooftop signs.
- Resort guest wings: platinum and ice-blue glazing with a neon roof line and a lit stair tower.

## Signs (one new 1024 x 1024 atlas, one mesh, one draw call for every sign in the window)

All text invented, readable English or Spanish, PG for 13+, Latin letters only, no real brand, chain, product,
person or business, no theme-park marks, not the pending sponsors. The game's own brands where they fit.

Shops and services (fascia, blade, rooftop and holo formats):
1. NOODLE BAR 9 (noodle bar)
2. RAMEN LUNA (ramen)
3. ARCADE ANTARES (arcade)
4. HOTEL ORBITA (hotel)
5. CAPSULA 27 (capsule hotel; 88 was dropped, as it is a hate-symbol number)
6. CLINICA ALBA (clinic)
7. VOLTAJE TECH (tech store)
8. PISTON & BOLT (parts shop)
9. COMETA DINER 24H (24-hour diner)
10. HOLO-GYM IMPULSO (holo-gym)
11. TACOS LA ANTENA (taqueria)
12. PANADERIA LUZ (bakery)
13. LAVANDERIA NEON (laundromat)
14. BOBA SATELITE (bubble tea)
15. FARMACIA 24 (pharmacy)
16. KARAOKE ESTRELLA (karaoke; KARAOKE LUCERO until the 2026-12-16 evening review, as Lucero is a real singer's name)
17. CINE MIRADOR (cinema)
18. BYTE MERCADO (electronics market)
19. MOTO RAYO (motorbike repair)
20. FLORERIA JAZMIN (florist)
21. LIBROS VOLTIO (bookshop)
22. HOTEL SOL NUEVO (hotel)
23. PARKING with a blinking arrow; OPEN 24 HOURS as a scrolling strip
24. FOLATA GARAGE (car service; VELA E CHARGE until the 2026-12-16 evening review)
25. Service sub-signs for the roadside pylons: ABIERTO · OPEN (flickers) and OPEN LATE

The game's own: OC ULTRA, ROSSINI GT and ROSSINI MOTORS, TEMPESTA, FOLATA and OC PURSUIT ("OUTRUN THE NIGHT") on big
billboards on tall buildings (16 m and up) and on the overhead street neon. Never on a roadside pylon under a shop's
name: a pylon pairs its shop with a matching holo board or a service sign. The Vela E is held back from every sign
until the owner decides whether it is visible (`owner-refs/DECISIONS.md`, Open); its board became OC PURSUIT.

Formats: shop fascias stay as they are (the four existing names on the old atlas); new blade signs on shopfronts,
rooftop neon on low and mid roofs, holographic wall panels on mid and tall walls, billboards on the tallest, and
overhead street-crossing neon gates on two main corridors (Lincoln Avenue downtown and Harbor Boulevard), 7.4 m clear
under the board, away from junction signals and ramp gantries. (Built: State College Boulevard too. The 2026-12-16
evening review found posts standing in the opposing lanes; now each post stands at least 0.5 m off every road's paved width,
and a divided road gets one gate across both carriageways, with a median post only where the median is wide enough.)
Blade signs hang above the shop's name when they fit under the roof and any roof sign, otherwise past the name's
end, otherwise not at all.

Material: Lambert with the atlas (lit by the sun by day: plain paint), plus an emissive term from the night uniform
(about 0.08 by day, about 1.9 at night on Ultra so the text blooms softly, flat on Retro). The tests check every name
against a deny-list of real brands.

## Wet streets: the streak technique

One additive, depth-tested, no-depth-write mesh for the whole tile window (one draw call), rebuilt with the signs when
the tile set changes: one quad per bright source (each neon sign and each street lamp), lying on the road at its foot.
The vertex shader turns each quad toward the camera in the district's own frame (the classic stretched reflection:
a vertical streak on screen under the light), its length a share of the distance; the fragment fades it along its
length, across its width and with distance (gone by about 140 m). Colour: the sign's own colour, the lamps' sodium
amber. Strength = night glow x wet. The road shader darkens the asphalt and adds a Fresnel sheen of the sky colour by
the same wet value. Retro: stepped streaks and a hard sheen band. Not on the freeways this pass. Looks only: grip is
untouched (Environment's grip changes only in simulated rain).

## Budget plan (phone first)

- No new lights, no per-sign draw calls. New draw calls in Anaheim: the sign mesh and the streak mesh (2).
- New materials: the sign material and the streak material (2). One new texture (the 1024 atlas, about 5.6 MB with
  mipmaps, painted once a session from a cached canvas).
- Neon trims, crowns and gates in the existing tile batches (vertex colour plus the spare paving code: no new
  attribute). Target: district triangles within about 10 % of START at the busiest spots; frame draw calls, triangles
  and GPU memory within 10 % (measured at the four spots, START vs final, in `control/gfx/anaheim-cyberpunk/`).
- Streaming unchanged: everything is built in `tile()` inside the existing stream budget; the atlas canvas is cached
  so entering the district paints nothing twice. No loading screen, fade or pause.
- Adaptive quality: when the governor has stepped down at all, crowns and beacons collapse, streaks hide and flicker
  stops (first to go). Reduced motion (the OS setting) stops flicker, blink and scroll.

## Untouched

Vega & Vinnie's (Claudina.ts), the Diamond lot (Lot57.ts, VenueLots.ts) and the cantina keep their own buildings and
signs exactly (neighbours may glow). Their windows keep the old glass (the district's glazing carries its own tag,
paving code 7, and only that gets the cool tint and sheen), and their grounds, car park aisles and lamps stay dry: no
wet darkening and no streaks. Street signals, ramp gantries, street-name and direction signs, roads,
collisions, traffic and the map attribution are unchanged. The freeway (Roads.ts) is unchanged.
