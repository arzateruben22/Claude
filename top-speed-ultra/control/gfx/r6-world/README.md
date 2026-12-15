# Parking the same car in Free Drive

The left half of each JPEG shows the hood view and the right shows that eye and aim in the walking renderer. The red hood now stays in place. Look down both rows for the same parked cars. The sky, pavement, surrounding buildings, exposure and field of view still differ.

| Venue | 375 × 812 | 1440 × 810 | Car displacement | Shared cars |
|---|---|---|---:|---:|
| Diamond Boulevard | [Before](lot57-375-before.jpg) · [After](lot57-375-after.jpg) | [Before](lot57-1440-before.jpg) · [After](lot57-1440-after.jpg) | 6.750 → 0 m | 12 |
| Vega & Vinnie’s | [Before](stoppage-375-before.jpg) · [After](stoppage-375-after.jpg) | [Before](stoppage-1440-before.jpg) · [After](stoppage-1440-after.jpg) | 26.456 → 0 m | 9 |

Run `node tests/venue-world.mjs <frozen-game.html> <tag>` against saved `npm run build` pages. Driving SHA-256 prefixes were `01d64190e715` and `01eda70c2559`. Playwright ran headless Chromium with SwiftShader. Daytime Retro Low, moderate traffic, identical parking positions with 22 and 16 cars in traffic. Eye and aim coordinates differed by under 0.1 mm between revisions. JPEG quality 80, wide halves scaled to 980 pixels. The original failed the offset assertion. Both revised visits passed the 2 mm limit.

Two daylight visitors per site kept their IDs and walking clock on both crossings. At Diamond Boulevard both moved 0.508 m during the 0.40 s sample. At the bar one paused and the other moved 0.339 m in 0.267 s. `node tests/anaheim-world.mjs` also checked the actual parking batches and collisions across Low, HD and Ultra, ten light poles, the bar footprint and pylon, and two visitors by day and six on busy evenings. Low and High still draw visitors only within range of an active crosswalk batch. The walking venues still add their own guests.

| Parked-model buffers in bytes | Automatic parking | Local visit |
|---|---:|---:|
| Diamond Boulevard Low and HD | 917,544 | 492,636 |
| Diamond Boulevard Ultra | 2,422,648 | 1,277,952 |
| Vega & Vinnie’s Low | 1,903,636 | 1,089,280 |
| Vega & Vinnie’s HD and Ultra | 2,963,132 | 1,719,664 |

These allocations cover parked geometry and instance arrays. Automatic freeway trips and direct starts keep the hourly fill. Local visits avoid building unused models. The driving meshes in `tests/anaheim-lot-arrival.mjs` stayed at 125,202 bytes and 2,628 triangles for Diamond Boulevard and 66,632 bytes and 1,494 triangles for the bar. Browser memory figures are estimates from software rendering.
