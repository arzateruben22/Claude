# Anaheim street drives · December 21, 2026

Run `npm run build`, freeze `dist/top-speed-ultra.html` and run `node tests/anaheim-grid-drive.mjs <frozen-file>`. The CPU leg runs the car physics at 120 Hz without traffic to isolate curb contacts. It drove 28 sections in both directions combined, covering 904 of 904 named links. The 2,672,675 ticks cover 241,329 m with overlaps. Minimum speed was 4.8 m/s. All through lanes measure 3.60 m.

The second leg renders the same graph in Free Drive with moderate traffic in headless Chromium on SwiftShader at 390 × 844, Retro. Each link opens the original Q80 JPEG. Counts are through lanes in the camera direction. The map has no surveyed lane or pocket counts. See [the geometry rules](../../../tools/anaheim/README.md).

|Street|Facing crossing|Link|Lanes|Cars|Moving in view|
|---|---|---:|---:|---:|---:|
|[West La Palma Avenue](la-palma-avenue.jpg)|North Anaheim Boulevard|1369|3|30|1|
|[West Lincoln Avenue](lincoln-avenue.jpg)|South Western Avenue|1011|3|32|1|
|[West Ball Road](ball-road.jpg)|South Magnolia Avenue|1062|3|32|2|
|[East Katella Avenue](katella-avenue.jpg)|Anaheim Way|739|4|32|1|
|[East Orangewood Avenue](orangewood-avenue.jpg)|South Sprague Lane|966|2|32|3|
|[South Euclid Street](euclid-street.jpg)|West Katella Avenue|1266|3|32|2|
|[South Brookhurst Street](brookhurst-street.jpg)|West Ball Road|1219|3|32|2|
|[South Harbor Boulevard](harbor-boulevard.jpg)|West Manchester Avenue|71|4|32|2|
|[Anaheim Boulevard](anaheim-boulevard.jpg)|East Cerritos Avenue|711|2|27|2|
|[South State College Boulevard](state-college-boulevard.jpg)|East Cerritos Avenue|681|3|32|2|

The street clip leaves about 397 m of Ball and 275 m of Orangewood unmapped. The test follows mapped cross streets around them. Ball uses 4,804.3 / 4,852.8 m of connectors and Orangewood 3,308.6 / 3,360.2 m. Anaheim Boulevard uses 190.5 / 192.1 m under other names. None of these distances are included as named-street coverage.
