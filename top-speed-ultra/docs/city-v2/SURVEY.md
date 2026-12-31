# Harbor field book, integration candidate

The overlays and measured runtime columns use the candidate game geometry. The reference is the supplied map data. Absolute field accuracy remains unverified.

South Harbor Boulevard at West Orangewood Avenue. First 300 m, x ±160 m and z ±150 m about (-7879.2, -8413.75). The survey includes the cross street and a block of context either side. Partial lots keep their whole outlines. Later blocks and Diamond are outside this extract.

[Corridor overlay](overlay/harbor.svg) · [Junction overlay](overlay/orangewood.svg) · [Lots and errors](overlay/frontages.svg) · [Sources and credits](SOURCES.md)

**M = MEASURED** in a published map field or point, without an independent site visit. **D = DERIVED** by geometry, interpolation or inspection of the game. **E = ESTIMATED** design choice or proxy. Unknown means the source is silent. The letters in headers apply to every value below that header. Horizontal positions are east x, south z in metres, relative to 33.72° N, 117.83° W. North is 0°, bearings increase clockwise. All heights and distances use metres. IDs in these tables are zero-based local keys.

## Accuracy on this block

| Quantity D | Count D | Largest discrepancy D | Acceptance | Comparison |
| --- | --- | --- | --- | --- |
| Directed road centre | 15 paths, 11064 samples | 0.393 m | PASS ≤0.50 m | Game spline chords to Overture segments in both directions, ≤0.25 m spacing |
| Lowered kerb lips | 4 markers | 0 m | PASS ≤0.75 m | Game concrete faces to mapped ramp markers only |
| Lot contours | 24 rings | 1 m | ≤1.00 m | Generator inputs against outer rings, both directions |
| Published lidar heights | 12 roofs | 0 m | ≤0.50 m | Generator inputs against the height field |
| Zebra centres | 4 | 0.008 m | D | Paint to crossing points |
| Stop stripe centres | 4 | 0.181 m | E | Paint to signal control points only |

The old fitted boxes missed a corner or recess by up to 20.026 m. Ring fidelity describes the baked input to the architecture generator. It says nothing about roof overhangs, façades or whether every lot has been built. No absolute survey accuracy, full kerb trace, independently measured eaves or installed traffic plan has been proven.

## Roads and grades

| Road D | City segments M | Length D | Start / end / peak bend ° D | Lanes / paved width E | mph M | Grid y endpoints / grade % D | Peak error D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 6 Harbor | 2641, 2642 | 229.58 | 358.28 / 358.17 / 0.67 | 3 + 3 / 22.8 | 40 | 37.62 to 38.6 / 0.43 | 0.014 |
| 7 Harbor | 2641 | 56.93 | 358.72 / 358.53 / 1.01 | 3 + 3 / 22.8 | 40 | 38.6 to 38.8 / 0.35 | 0.024 |
| 10 Orangewood | 2699, 2700, 2703 | 196.12 | 90 / 88.31 / 1.69 | 2 + 2 / 15.6 | 40 | 39.09 to 39.39 / 0.15 | 0.036 |
| 11 Harbor | 2701, 2710 | 326.9 | 178.6 / 178.55 / 0.09 | 3 one-way / 12 | 35 | 39.77 to 39.26 / -0.16 | 0.003 |
| 12 Harbor | 2701 | 79.6 | 176.88 / 178.85 / 3.12 | 3 one-way / 12 | 35 | 39.26 to 39.02 / -0.3 | 0.08 |
| 13 Harbor | 2702 | 222.16 | 357.38 / 359.18 / 2.06 | 3 one-way / 12 | 35 | 39.09 to 39.8 / 0.32 | 0.057 |
| 15 Harbor | 2704 | 67.97 | 31.76 / 359.57 / 28.97 | 3 one-way / 22.8 to 12 in 40 m | 40 | 38.8 to 39.09 / 0.43 | 0.393 |
| 16 Harbor | 2705 | 69.93 | 179.19 / 138.96 / 42.38 | 3 one-way / 12 to 22.8 in 40 m | 40 | 39.02 to 38.8 / -0.31 | 0.373 |
| 17 Orangewood | 2706 | 15 | 91.15 / 91.15 / 0 | 2 + 2 / 15.6 | 40 | 39.02 to 39.09 / 0.47 | 0 |
| 18 Orangewood | 2707 | 152.61 | 90.67 / 88.6 / 1.4 | 2 + 2 / 15.6 | 35 | 38.18 to 39.02 / 0.55 | 0.025 |

Lengths and elevations cover full map links. Error is clipped to the stated survey window. The east-west median link is 17. Road samples match directed city spans, including the reverse of each two-way link. A bend is the greatest change of bearing between successive source chords. The height grid is 60 m, quantised to 0.25 m. Grade is rise divided by link length. The runtime street surface still uses its continuous plane to preserve ramp joins.

Lane counts follow the drive importer’s road-class rule. Lane width is 3.60 E, shoulder allowance 0.60 E per side. The combined south approach splits, with the last 40 m of the narrowing end tapered in the game. No independent bike lane, parking lane, planting-strip or turn-lane dimensions are present. The standard game sidewalk is 2.80 E, distinct from the 20 mapped footway centre paths. The return treatment uses a 1.85 E apron, 2% E crossfall, 0.15 E upright kerb and a 0.62 E warning field.

## One junction, two median nodes

West node (-7886.7, -8413.9) M and east node (-7871.7, -8413.6) M are 15 m apart D with 0.3 m z offset D. The residual centre median is 3 m E using game widths. Both nodes occur in observedSignals. Crossing angles D are 12 × 10 = 91.15°, 12 × 18 = 90.25°, 15 × 10 = 89.57°, 15 × 18 = 89.03°.

| Road / path D | Bearing D / lanes E | Crossing M / source offset D / game D | Control D / stop reference E / stripe centre D | Crossing / stripe errors D | Game mast x,z D | Arrow E | Movement paths D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10 / -22 | 270 / 2 | 3778 / 9.9 / 9.9 | 12.2 / 12.73 / 12.195 | 0.001 / 0.005 | -7864.05, -8422.05 | via divider | right -27, left -36 → -33, through -36 → -38 |
| 12 / -25 | 178.85 / 3 | 3774 / 15 / 15 | 17.2 / 17.74 / 17.205 | 0.007 / 0.009 | -7893.58, -8424.77 | shared left | through -33, left -35 → -21, right -38 |
| 15 / -31 | 359.57 / 3 | 3775 / 13.2 / 13.2 | 15.4 / 15.94 / 15.405 | 0.008 / 0.003 | -7864.99, -8402.74 | shared left | right -21, through -27, left -36 → -38 |
| 18 / -37 | 88.6 / 2 | 3771 / 12.3 / 12.3 | 14.2 / 14.92 / 14.385 | 0.005 / 0.181 | -7896.57, -8405.2 | via divider | right -33, through -35 → -21, left -35 → -27 |

Offsets are upstream from each approach end. The mapped point represents the traffic control. The physical pole and stop bar are inferred. Preserve 0.40 m E minimum clear space between paint edges. The stop stripe occupies 0.35 to 0.72 m downstream of the shared stop reference. The actual game uses 3.00 m E zebra paint, one simulated head per mast arm, no dedicated left phase and no separate pedestrian signal heads. The two axes alternate under a 36 s E cycle. Actual pole count, pedestrian controls, striping type and phase timing are unknown.

LaneGuides marks a shared inner left on each direct turn, with at least 28 m E of solid separator in the approach. A turn through the short median link has no direct approach arrow. There is no inferred exclusive bay. The path table lists simulated single turns and through movements. A U-turn via two successive lefts is outside that comparison. No local legal turn permissions are implied.

| Ramp x,z M | Corner radius E | Road-edge gap D | Cut to marker D |
| --- | --- | --- | --- |
| -7897.3, -8401 | 7.13 adjacent median | 4.798 | 0 |
| -7897.7, -8427.2 | 5.21 walk fit | 4.723 | 0 |
| -7864.3, -8427.1 | 7.66 walk fit | 2.037 | 0 |
| -7862.8, -8402.2 | 7.13 walk fit | 2.829 | 0 |

The radius estimate uses the median circumradius of adjacent short sidewalk chords, excluding the ramp spur. Where a corner has only one usable chord, the other three corners provide a fallback. The mesh shortens a tight axis to clear the playable road. The ramp remains at the recorded point. A driveable edge marks the lane envelope. Only the four ramp markers are mapped.

## Frontage inventory

| Game / source ID D | Corners / x × z / area m² D | Height | Floors / floor heights E | Roof profile E | Road / walk / parking D | Front edge / entry x,z E | Old box error D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 3869 / 1944 | 8 / 24.9 × 23.6 / 565.7 | 6.1 M lidar | 1 M / 4.26 low fold | 4.26 to 6.1 folded | 7.07 / 14 / 83.73 | 6 / -7845.4, -8436.2 | 2.38 |
| 3868 / 1943 | 43 / 67 × 75.8 / 2038.5 | 7.8 E | 2 E / 3.31 + 3.18 | 6.49 to 7.8 hip | 14.61 / 9.25 / 57.73 | 25 / -7847.25, -8472.85 | 8.38 |
| 5642 / 4600 | 4 / 13 × 15.7 / 194 | 4.1 M mapped | 1 E / 3.45 | 3.45 deck, 4.1 coping | 12.97 / 0.68 / 106.3 | 3 / -7851.3, -8282.5 | 1.44 |
| 5641 / 4598 | 24 / 23.4 × 14 / 260.7 | 4.9 M lidar | 1 M / 4.25 | 4.25 deck, 4.9 coping | 10.33 / 0.86 / 22.48 | 4 / -7899.35, -8336.3 | 1.87 |
| 5640 / 4597 | 4 / 26.1 × 25.7 / 334.3 | 5.8 M lidar | 1 E / 5.15 | 5.15 deck, 5.8 coping | 9.97 / 6.18 / 14.9 | 2 / -7908.7, -8375.7 | 1.87 |
| 5639 / 4596 | 4 / 16.2 × 8.6 / 135.3 | 4.9 M lidar | 1 E / 4.25 | 4.25 deck, 4.9 coping | 5.2 / 3.5 / 83.92 | 2 / -7859.75, -8374.4 | 1.26 |
| 5638 / 4595 | 10 / 24.1 × 24.7 / 554 | 7 M lidar | 2 E / 3.25 + 1 × 3.1 | 6.35 deck, 7 coping | 8.03 / 4.71 / 86.28 | 7 / -7857.3, -8326.75 | 2.4 |
| 5637 / 4594 | 8 / 24.1 × 25.6 / 347.5 | 4.4 M mapped | 1 E / 3.75 | 3.75 deck, 4.4 coping | 19.1 / 16.6 / 104.21 | 0 / -7825.35, -8383.8 | 1.97 |
| 5636 / 4593 | 6 / 15.7 × 19.1 / 273.7 | 4.4 M mapped | 1 E / 3.75 | 3.75 deck, 4.4 coping | 25.43 / 16.71 / 128.75 | 5 / -7807.3, -8380.05 | 1.79 |
| 5635 / 4592 | 4 / 11.4 × 17.9 / 198.8 | 7 M lidar | 2 E / 3.25 + 1 × 3.1 | 6.35 deck, 7 coping | 12.01 / 4.99 / 165.89 | 0 / -7772.4, -8393.9 | 1.52 |
| 5634 / 4591 | 4 / 11.5 × 17.9 / 199.4 | 7 M lidar | 2 E / 3.25 + 1 × 3.1 | 6.35 deck, 7 coping | 10.84 / 6.93 / 178.95 | 0 / -7759.4, -8395.25 | 1.55 |
| 3883 / 1961 | 32 / 68.5 × 76.6 / 2028.8 | 6 E | 1 E / 5.35 | 5.35 deck, 6 coping | 12.45 / 8.69 / 55.26 | 4 / -7856.8, -8565.9 | 20.03 |
| 3873 / 1948 | 54 / 72.3 × 25.7 / 1411.4 | 6.1 M lidar | 1 E / 5.45 | 5.45 deck, 6.1 coping | 9.48 / 0.82 / 150.88 | 31 / -7723.05, -8432.1 | 8.73 |
| 3872 / 1947 | 4 / 22.7 × 14.1 / 317.1 | 4.3 M lidar | 1 E / 3.65 | 3.65 deck, 4.3 coping | 10.25 / 4.36 / 216.27 | 1 / -7713.8, -8396.45 | 1.93 |
| 3871 / 1946 | 4 / 11.4 × 17.8 / 198.3 | 4.8 M mapped | 1 E / 4.15 | 4.15 deck, 4.8 coping | 9.45 / 5.27 / 204.76 | 0 / -7732.6, -8397.05 | 1.5 |
| 3870 / 1945 | 4 / 11.4 × 17.9 / 198.8 | 7.3 M lidar | 2 E / 3.55 + 1 × 3.1 | 6.65 deck, 7.3 coping | 9.52 / 5.4 / 192.43 | 0 / -7745.9, -8396.8 | 1.52 |
| 3867 / 1942 | 32 / 92.6 × 50.4 / 4108.1 | 18.8 M mapped | 5 E / 5.75 + 4 × 3.1 | 18.15 deck, 18.8 coping | 14.2 / 9.23 / 2.51 | 11 / -7956.8, -8437.6 | 10.12 |
| 3842 / 1912 | 20 / 29.7 × 32.1 / 793.4 | 5 M mapped | 1 E / 4.35 | 4.35 deck, 5 coping | 13.44 / 1.7 / 3.55 | 8 / -7912.1, -8576.2 | 3.85 |
| 2546 / 47 | 6 / 42.6 × 16.1 / 622.4 | 4.3 M mapped | 1 E / 3.65 | 3.65 deck, 4.3 coping | 24.63 / 0.38 / 1 | 5 / -8008.9, -8381.3 | 3.15 |
| 2545 / 46 | 28 / 43.3 × 85.9 / 1403.5 | 6 E | 1 E / 5.35 | 5.35 deck, 6 coping | 9.42 / 2.41 / 0 | 10 / -7966.3, -8396.8 | 14.48 |
| 2544 / 45 | 5 / 17.1 × 16.8 / 273.8 | 5.5 M lidar | 1 E / 4.85 | 4.85 deck, 5.5 coping | 30.9 / 21.34 / 2.35 | 1 / -7924.3, -8364.5 | 1.6 |
| 2543 / 44 | 12 / 83.4 × 33.9 / 974.4 | 8.5 M lidar | 2 E / 4.75 + 1 × 3.1 | 7.85 deck, 8.5 coping | 11.57 / 0.41 / 9.83 | 10 / -7899.45, -8303.25 | 15.9 |
| 2542 / 43 | 4 / 18.4 × 13.7 / 249.8 | 3.8 M mapped | 1 E / 3.15 | 3.15 deck, 3.8 coping | 29.96 / 0.91 / 37.32 | 0 / -7917.25, -8281.25 | 1.58 |
| 2541 / 42 | 14 / 82.7 × 26.6 / 1199.4 | 6 E | 1 E / 5.35 | 5.35 deck, 6 coping | 11.72 / 4.01 / 49.41 | 12 / -7898.1, -8252.4 | 9.7 |

The raw outline stays intact in the accuracy comparison. The build uses relative decimetres. Two fitted returns E protect mapped service lanes. Lot 5637 has a 1.00 m setback at vertex 0 by way 3777 and a recessed corner pier below the eave. Lot 2541 has a 0.90 m setback at vertices 2 and 3 by way 3803. All other plan vertices follow the source. Dimensions above are axis-aligned spans. Edge indices start at zero and follow the decoded outer ring. The setback columns give the shortest separation to the nominal game road edge, mapped sidewalk centre and nearest mapped parking polygon boundary. The latter does not establish parking in front. Closed courtyards and holes stay separate. The first two entries use the recessed diner door and the south motel office. Other entry points are mid-edge estimates, with orientation chosen for the frontage that faces a street.

The lowest folded surface and the motel ridge reflect the supplied design direction. Flat decks use a provisional 0.65 m E coping and estimated upper-floor spacing. Eave, ridge, plant size and parapet splits are not present in the source. HVAC placement and surface equipment are unknown on every row. The 24 selected lots include houses on the cross street and end parcels. The 38 other intersecting records appear below and in the corridor drawing as context. No game replacement is inferred for them.

| Context source M | Game ID D | Corners / area m² D | Height | Floor count | Roof E | Road / walk / parking D | Likely entry E |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 33 | 2533 | 4 / 278.2 | 7.3 M lidar | 2 E | 6.65 deck, 7.3 coping | 110.92 / 4.79 / 56.47 | -7997.6, -8265 |
| 34 | 2534 | 4 / 279.4 | 6.4 M lidar | 2 E | 5.75 deck, 6.4 coping | 109.8 / 4.8 / 36.33 | -8011.05, -8296.4 |
| 35 | 2535 | 4 / 125.6 | 6 E | 1 E | 5.35 deck, 6 coping | 98.43 / 15.56 / 25.48 | -7985.95, -8289.2 |
| 36 | none | 4 / 124.5 | 6 E | 1 E | 5.35 deck, 6 coping | 98.43 / 15.5 / 44.34 | -7985.2, -8267.7 |
| 48 | 2547 | 4 / 278.8 | 6.7 M lidar | 2 E | 6.05 deck, 6.7 coping | 51 / 4.78 / 26.01 | -8013.1, -8355.2 |
| 49 | none | 4 / 120.1 | 6 E | 1 E | 5.35 deck, 6 coping | 44.23 / 20.08 / 13.37 | -7991.3, -8362.2 |
| 50 | 2548 | 4 / 125.7 | 6 E | 1 E | 5.35 deck, 6 coping | 64.23 / 26.18 / 13.36 | -7990.7, -8342.2 |
| 51 | 2549 | 4 / 123.5 | 6 E | 1 E | 5.35 deck, 6 coping | 85.32 / 16.21 / 13.51 | -7990.05, -8321.1 |
| 52 | 2550 | 4 / 278.8 | 7 M lidar | 2 E | 6.35 deck, 7 coping | 93.4 / 4.58 / 27.72 | -8011.8, -8312.8 |
| 53 | 2551 | 4 / 279.4 | 6.4 M lidar | 2 E | 5.75 deck, 6.4 coping | 67.8 / 4.69 / 25.98 | -8012.65, -8338.4 |
| 1913 | 3843 | 60 / 2284.8 | 10.5 M mapped | 3 E | 9.85 deck, 10.5 coping | 80.25 / 34.15 / 0.3 | -7979.1, -8575.8 |
| 1941 | none | 4 / 118.7 | 7.2 M mapped | 2 E | 6.55 deck, 7.2 coping | 45.16 / 41.65 / 13.28 | -7941.05, -8479.35 |
| 1949 | 3874 | 10 / 2193.4 | 6.1 M mapped | 1 E | 5.45 deck, 6.1 coping | 49.76 / 26.53 / 164.56 | -7735.45, -8471.95 |
| 1952 | 3877 | 20 / 2974.4 | 6.7 M lidar | 2 E | 6.05 deck, 6.7 coping | 84.3 / 47.59 / 136.11 | -7765.3, -8505.95 |
| 1953 | 3878 | 4 / 499.1 | 6.7 M lidar | 2 E | 6.05 deck, 6.7 coping | 43.06 / 6.36 / 139.04 | -7765.4, -8464.75 |
| 4565 | 5609 | 4 / 247.4 | 3.4 M lidar | 1 E | 2.75 deck, 3.4 coping | 44.22 / 3.14 / 208.89 | -7717.55, -8362.25 |
| 4566 | 5610 | 4 / 246.7 | 3.4 M lidar | 1 E | 2.75 deck, 3.4 coping | 29.91 / 3.8 / 208.19 | -7718.5, -8376.6 |
| 4567 | 5611 | 4 / 317.3 | 5.2 M lidar | 1 E | 4.55 deck, 5.2 coping | 53.08 / 24.59 / 207.5 | -7728.75, -8353.4 |
| 4568 | 5612 | 4 / 198.3 | 7 M lidar | 2 E | 6.35 deck, 7 coping | 79.32 / 30.97 / 193.72 | -7745, -8327 |
| 4569 | 5613 | 4 / 198.3 | 4 M mapped | 1 E | 3.35 deck, 4 coping | 79.24 / 29.09 / 207.43 | -7731.2, -8327.3 |
| 4570 | 5614 | 4 / 162.9 | 3.1 M lidar | 1 E | 2.45 deck, 3.1 coping | 91.01 / 4.74 / 222.51 | -7712, -8315.75 |
| 4571 | 5615 | 4 / 162.5 | 3.1 M lidar | 1 E | 2.45 deck, 3.1 coping | 77.3 / 4.82 / 220.7 | -7712.35, -8329.45 |
| 4574 | 5618 | 4 / 228.1 | 3.4 M lidar | 1 E | 2.75 deck, 3.4 coping | 125.13 / 4.26 / 221.57 | -7715.65, -8281.65 |
| 4575 | 5619 | 4 / 226.6 | 3.1 M lidar | 1 E | 2.45 deck, 3.1 coping | 132.64 / 4.06 / 226.43 | -7731.05, -8264.25 |
| 4579 | 5623 | 4 / 316.6 | 4.9 M lidar | 1 E | 4.25 deck, 4.9 coping | 100.64 / 21.89 / 215.22 | -7724.95, -8305.95 |
| 4580 | none | 5 / 62.7 | 3.4 M lidar | 1 E | 2.75 deck, 3.4 coping | 117.23 / 33.61 / 207 | -7745.7, -8283 |
| 4581 | 5624 | 4 / 210.7 | 7.3 M lidar | 2 E | 6.65 deck, 7.3 coping | 90.49 / 6.82 / 177.22 | -7773.95, -8288.25 |
| 4582 | 5625 | 4 / 210.7 | 6.7 M lidar | 2 E | 6.05 deck, 6.7 coping | 90.17 / 6.64 / 181.66 | -7773.8, -8275.35 |
| 4583 | 5626 | 4 / 228.4 | 3.4 M lidar | 1 E | 2.75 deck, 3.4 coping | 100.34 / 5.88 / 196.4 | -7763.05, -8252.15 |
| 4584 | 5627 | 4 / 226.4 | 3.4 M lidar | 1 E | 2.75 deck, 3.4 coping | 86.94 / 3.46 / 184.29 | -7776.45, -8251.95 |
| 4585 | 5628 | 4 / 190.8 | 3.4 M lidar | 1 E | 2.75 deck, 3.4 coping | 87.01 / 3.25 / 167.86 | -7765.6, -8316.9 |
| 4586 | 5629 | 4 / 210.4 | 4.8 M mapped | 1 E | 4.15 deck, 4.8 coping | 90.5 / 6.77 / 173.37 | -7774.3, -8301.85 |
| 4587 | 5630 | 4 / 198.8 | 7.3 M lidar | 2 E | 6.65 deck, 7.3 coping | 61.76 / 7.17 / 168.42 | -7765.95, -8344.15 |
| 4588 | 5631 | 4 / 189.6 | 3.4 M lidar | 1 E | 2.75 deck, 3.4 coping | 75.11 / 3.26 / 165.62 | -7765.85, -8330.7 |
| 4589 | 5632 | 4 / 198.9 | 7.3 M lidar | 2 E | 6.65 deck, 7.3 coping | 35.26 / 7.46 / 168.41 | -7766.25, -8370.6 |
| 4590 | 5633 | 4 / 198.6 | 7.3 M lidar | 2 E | 6.65 deck, 7.3 coping | 48.44 / 6.37 / 167.43 | -7767.1, -8357.45 |
| 4599 | none | 4 / 69.1 | 6 E | 1 E | 5.35 deck, 6 coping | 12.68 / 0 / 52.28 | -7900.15, -8290.9 |
| 4601 | none | 4 / 58.2 | 6 E | 1 E | 5.35 deck, 6 coping | 37.98 / 11.44 / 132.06 | -7826.3, -8281.45 |

## Service access and transit

| Service segment M | Class M | Start M | End M | Length D | Cover M |
| --- | --- | --- | --- | --- | --- |
| 1423 | service | -7695.8, -8414.9 | -7781, -8413.6 | 460.75 | unknown |
| 1457 | driveway | -7873.4, -8484.3 | -7831.7, -8484.7 | 41.7 | mapped covered span |
| 1458 | driveway | -7955.7, -8493.1 | -7890.4, -8493.4 | 65.3 | unknown |
| 1474 | service | -8011.2, -8533 | -7893.1, -8600 | 304.51 | unknown |
| 3755 | driveway | -8013.8, -8414.4 | -7955.7, -8493.1 | 136.8 | unknown |
| 3760 | driveway | -7966.6, -8414.2 | -7963.7, -8324.8 | 89.45 | mapped covered span |
| 3769 | service | -7928.3, -8413.7 | -7887.1, -8366.8 | 84.41 | unknown |
| 3777 | service | -7825.6, -8413.2 | -7871, -8386.1 | 72.12 | unknown |
| 3780 | driveway | -7872.6, -8449.4 | -7813.4, -8454.7 | 59.77 | unknown |
| 3783 | service | -7871, -8366.2 | -7840.8, -8386.8 | 49.93 | unknown |
| 3784 | driveway | -7876.3, -8304 | -7876.9, -8322.8 | 320.6 | unknown |
| 3791 | service | -7788.1, -8268.6 | -7875.2, -8265.6 | 88.11 | unknown |
| 3800 | driveway | -7876, -8290.6 | -7963.8, -8277.7 | 100.8 | mapped covered span |
| 3803 | driveway | -7968, -8264.9 | -7875.2, -8265.6 | 92.8 | unknown |
| 3826 | driveway | -7812.9, -8413.2 | -7813.4, -8454.7 | 41.5 | unknown |

These whole service spans touch a mapped game link. The endpoint order is the source order. The covered passage on 1457 goes through the motel west wing. Unmapped markings and private access rights are unknown. The compact file retains intermediate vertices and any fractionally covered portions. The 5 mapped parking polygon boundaries are context only. Mapped bus stops M, including nearby distinct source records, are (-7898.9, -8374.7), (-7863, -8526.7), (-7863.1, -8522.6), (-7896.9, -8500.1), (-7902.5, -8265.2).

## Reproduce

Use the integration candidate with the calibrated StreetGraph, Signals and HarborCorners code. On the stock build the marker and calibration tests fail. From top-speed-ultra run `node tools/city-v2/survey.mjs` to rebuild the JSON, this report and all three overlays. Use `--check` for a byte comparison without writing. The current game graph, paint and concrete are loaded with the existing full-town test switch. Shipping remains closed by default. Run `node tests/city-v2-survey.mjs` and `node tests/city-v2-junctions.mjs`. In-memory negative checks use `--break-corner` and `--break-angle` respectively. Neither writes the sources.
