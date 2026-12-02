# One More Orbit, Season 4: The Same Sunset on Every Planet (treatment v1, 2 Dec 2026)

Owner's brief (2 Dec 2026): a new long video (8+ min, monetizable), then clips cut from it. The viewer must SEE the
difference. "Let the visuals do the talking." Low usage.

## The one idea
One camera. One horizon line. One figure standing on the left third, looking at the Sun. Every chapter we swap the
world under their feet and watch the Sun go down again. Same framing every time, so the eye reads only what changed:
the size of the Sun, the colour of the sky, how long it takes, what is hanging in the sky with it.

Escalation = outward from the Sun (the Sun keeps shrinking, the sky keeps getting stranger), ending on a world where
the Sun is just a star. Last shot loops to the first: back on Earth, the ordinary sunset now looks like a miracle.

## Words
- No narration over the pictures. Each chapter has ONE spoken hook line (2-4 s, AI voice per SEASON-FORMAT) and ONE
  cliffhanger line at its end. Everything else is on-screen: a world label, a live "Sun size vs Earth" readout, and
  at most two chips per chapter (chips never repeat the spoken line). ~20 spoken words per chapter.
- Sound does the rest: the channel's E dorian pads; each world gets its own tone colour (thin air = dry and close,
  thick air = muffled, no air = near silence).

## Chapters (order outward; ~60-65 s each; parts 1-8 = chapters 1-8 in 9:16)
| # | World (vantage) | What you SEE change | Twist chip | Cliff to next |
|---|---|---|---|---|
| 0 | Cold open: Earth beach, ordinary sunset, freeze, the world swaps under the figure | | | "Same Sun. Different planet." |
| 1 | Mercury surface | Black sky at sunset, Sun ~2.5-3x wider, blinding, no glow at all | Near perihelion, at some longitudes the Sun stops and backs up in the sky | "Now add air. Too much air." |
| 2 | Venus surface | No Sun disk at all: a dim yellow-orange smear through the cloud deck | The Sun rises in the west, and a sunset takes weeks | "Next world: half the light." |
| 3 | Mars (Gale crater) | Butterscotch daytime sky, smaller Sun, then a BLUE sunset glow around the Sun | The colours are backwards from Earth's | "Next, a planet fills the sky." |
| 4 | Europa (Jupiter's sky) | Tiny hard Sun, black sky, Jupiter ~12° wide hanging fixed; the Sun slides behind Jupiter | An eclipse that lasts hours, every few days | "Further out, the sky turns orange again." |
| 5 | Titan (Saturn's moon) | Thick orange haze, the Sun a faint pale disk, lakes reflecting it | Air four times denser than Earth's on a moon | "Then the Sun stops setting for decades." |
| 6 | Uranus (cloud tops, near the pole) | Pale cyan sky; the Sun circles the horizon and doesn't set | Sideways planet: ~42 years of day, ~42 of night at the poles | "Out here, the Sun is about to shrink to a dot." |
| 7 | Neptune / Triton | Sun ~1/30 of Earth's width, a blazing point; Neptune huge and blue | Still far brighter than our full Moon | "One more world. The Sun is about to become just a star." |
| 8 | Pluto | Sun = the brightest star; blue haze rings the horizon (New Horizons) | "Pluto time": noon looks like our dusk | (part 8 stops before the payoff) |
| 9 | Payoff: back on Earth | The ordinary sunset, now with the whole row of suns lined up as a strip | Only one world gets this | loops to the first shot |

Length: cold open 0:20 + 8 x ~0:62 + payoff 0:50 = ~9:30 before trims (target 8:30-9:30, never under 8:00).

## Look rules
- The scenes are physical: a sunset is orange on Earth and Titan because of the air. The bible's "no warm hues" rule
  applies to the HUD/brand layer (teal/lilac/ice readouts, Lexend/Martian Mono), not to sky physics.
- One renderer: a single-scattering atmosphere shader (Rayleigh + Mie per world) + terrain silhouette + Sun disk with
  limb darkening + bloom. Same shader for every world, so the comparison is honest.
- One scene, two renders (16:9 2560x1440 long film, 9:16 1080x1920 parts) per SEASON-FORMAT.

## Facts to source before scripting (all OPEN; derivations carry no URL)
- Sun's apparent width ∝ 1/distance (derivation from mean distances): Mercury ~2.6x, Venus ~1.4x, Mars ~0.66x,
  Jupiter ~0.19x, Saturn ~0.11x, Uranus ~0.05x, Neptune ~0.033x, Pluto ~0.025x Earth's.
- Brightness ∝ 1/distance² (derivation). Sun from Neptune/Pluto still far brighter than our full Moon: needs a source.
- Mercury's Sun stalls/reverses near perihelion at some longitudes: needs a source (NASA).
- Venus: retrograde rotation, solar day ~117 Earth days; surface light through clouds (Venera images): needs sources.
- Mars blue sunsets (Curiosity/Spirit images, dust forward scattering): needs a source (NASA/JPL).
- Jupiter's apparent width from Europa (~12°, derivation from radius and orbit) and eclipse length: source for eclipses.
- Titan surface pressure ~1.5x, density ~4x Earth's; hazy orange light: needs a source.
- Uranus tilt ~98°, ~42-year polar day: needs a source.
- Pluto: Sun as a bright star; blue haze (New Horizons); "Pluto time" (NASA): needs sources.
