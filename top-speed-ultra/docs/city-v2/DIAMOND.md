# Diamond Boulevard • west frontage

[Overlay of the first two candidate sites](overlay/diamond-west.svg) • [Source attribution](SOURCES.md)

The two west-side outlines come from the existing South Dupont game map. Galería Prisma and Café Azahar are fictional design assignments. Neither name identifies a real occupant. This is an offline survey, with no new buildings in the game.

| Candidate | Source ring / current game box | East edge | Ring area | Height | Largest sampled mismatch | Smallest gap to paving |
| --- | --- | ---: | ---: | --- | ---: | ---: |
| Galería Prisma | 1590 / 1413 | 73.70 m | 2,533.69 m² | 4.8 m mapped | 5.77 m | 16.79 m |
| Café Azahar | 1592 / 1414 | 24.00 m | 937.64 m² | 4.6 m lidar field | 3.23 m | 2.81 m |

The dashed boxes fall short of the mapped outlines on both sites. The largest gap exceeds the one-metre goal on each. Do not simply decorate those boxes. Use the source rings for the shells. The café has the smaller margin to the driving surface. Check its entrance, walk path and setbacks in the game before placing planters or seats.

The script samples both boundaries at intervals no greater than 10 cm. Each sample measures the closest point on the opposing polygon. The table gives the larger of the two maximum distances. It uses 2,176 and 1,264 source samples respectively for the gap to the game's paved surface. That gap is an estimate based on the game road width. It does not establish a surveyed property line or sidewalk width. The heights refer to building records. Roof shape, façade arrangement and entrances remain unverified.

Run `node tools/city-v2/diamond-front.mjs --check` from `top-speed-ultra` to repeat the clearance checks, reject a deliberately swapped parcel and compare the SVG with a fresh computation. Omit `--check` to regenerate the overlay.
