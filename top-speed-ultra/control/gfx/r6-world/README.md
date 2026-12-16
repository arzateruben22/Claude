# Parking the same car in Free Drive

The left half of each JPEG shows the hood view and the right shows that eye and aim in the walking renderer. The red hood now stays in place. Look down both rows for the same parked cars. The sky, pavement, surrounding buildings, exposure and field of view still differ.

| Venue | 375 × 812 | 1440 × 810 | Car displacement | Shared cars |
|---|---|---|---:|---:|
| Diamond Boulevard | [Before](lot57-375-before.jpg) · [After](lot57-375-after.jpg) | [Before](lot57-1440-before.jpg) · [After](lot57-1440-after.jpg) | 6.750 → 0 m | 12 |
| Vega & Vinnie’s | [Before](stoppage-375-before.jpg) · [After](stoppage-375-after.jpg) | [Before](stoppage-1440-before.jpg) · [After](stoppage-1440-after.jpg) | 26.456 → 0 m | 9 |

Run `node tests/venue-world.mjs <frozen-game.html> <tag> --rain` using frozen `npm run build` pages. SHA-256 prefixes were `01d64190e715` and `f108b7b88a04` (combined round candidate). Headless Chromium with SwiftShader, Retro Low, moderate moving traffic, 12:30 Pacific. Same parked pose in both builds. There were 22 passing vehicles at Diamond Boulevard, and 18 before and 24 after at the bar. JPEG quality 80 with wide halves scaled to 980 pixels.

Previously both rooms used a clear sky. The paired pictures show the old dry view beside a rain-soaked car view, then the same parking and rain on foot. The original lacked the weather handoff and failed the new test. Both revised visits retained rain and wetness 1.0 from seat to lot and back. The walking clock read 12:30 at both venues. Low and HD use 720 drops in place of the cloud sprite draw under the storm sky. Ultra retains the clouds and 1,800 drops. The floor plan excludes drops in the room. A Changing sky takes the active weather on arrival. It does not advance the car’s four-minute weather cycle on foot.

Two daylight visitors per site kept their IDs and walking clock on both crossings. At Diamond Boulevard both moved 0.445 m during the 0.350 s sample. At the bar one paused and the other moved 0.360 m in 0.283 s. `node tests/anaheim-world.mjs` also checked the actual parking batches and collisions across Low, HD and Ultra, ten light poles, the bar footprint and pylon, and two visitors by day and six on busy evenings. Low and High still draw visitors only within range of an active crosswalk batch. The walking venues still add their own guests.

| Parked-model buffers in bytes | Automatic parking | Local visit |
|---|---:|---:|
| Diamond Boulevard Low and HD | 917,544 | 492,636 |
| Diamond Boulevard Ultra | 2,422,648 | 1,277,952 |
| Vega & Vinnie’s Low | 1,903,636 | 1,089,280 |
| Vega & Vinnie’s HD and Ultra | 2,963,132 | 1,719,664 |

These allocations cover parked geometry and instance arrays. Automatic freeway trips and direct starts keep the hourly fill. Local visits avoid building unused models. The driving meshes in `tests/anaheim-lot-arrival.mjs` stayed at 125,202 bytes and 2,628 triangles for Diamond Boulevard and 66,632 bytes and 1,494 triangles for the bar. Browser memory figures are estimates from software rendering.

### Driving

Mean draws and triangles per frame, then peak estimated WebGL MiB. A single value means unchanged at the precision shown. Arrows run from base to candidate.

| View | 375 calls | Tris | MiB | 1440 calls | Tris | MiB |
|---|---:|---:|---:|---:|---:|---:|
| Low day | 124.7 | 319,414 | 63.28 | 141.7 | 330,397 | 83.32 |
| Low night | 128.0 | 319,776 | 63.28 | 144.7 | 330,711 | 83.32 |
| High day | 157.7 | 457,896 | 166.82 | 174.7 | 475,943 | 231.86 |
| High night | 161.0 | 459,042 | 166.99 | 176.0 | 470,703 | 231.86 |
| Ultra day | 265.5 | 802,906 | 177.35 | 296.7 | 840,601 | 271.98 |
| Ultra night | 268.8 | 804,167 | 177.55 | 297.8 | 835,759 | 271.98 |

### On foot with the driving page still open

Run `node tests/embedded-venue-moving.mjs <before.html> <after.html>`. At 375 × 812, DPR 1, start from High driving with traffic, then take two moving views per time and quality on foot. Diamond Boulevard was Packed. The bar targeted 60 guests. The final comparison reused the original twelve frames per venue against the combined build with #38, #40, #41 and #42. All 24 positions and guest counts matched. No HD draw count rose.

The first roster raised the Diamond Boulevard peak from 522.1 to 523.8 MiB. Releasing driving shadow and compositor targets reduced both lots to 461.1 and 447.6. Releasing reconstructible texture and buffer allocations helped once outside, but the first draw still overlapped two renderers. The last change in #38 schedules that draw at the door pose. Here are the measured peaks in MiB. The original walking comparison reset the counter after each clock change. The arrival and resume columns are separate captures covering those steps. This does not bound every transient during a preset change.

| Location | First arrival trial | Final arrival | Walking before → after | Final resume |
|---|---:|---:|---:|---:|
| Diamond Boulevard | 411.3 | 292.0 | 522.1 → 292.7 | 296.1 |
| Vega & Vinnie’s | 448.6 | 295.3 | 526.9 → 274.8 | 276.8 |

Both returns had a live sky, moving traffic and zero WebGL errors or context losses. These are software allocation estimates, with little headroom on the simulated phone.

| Lot | Mode | Mean calls | Mean triangles | Peak MiB |
|---|---|---:|---:|---:|
| Diamond | HD day | 140.5 → 128.5 | 406,006 → 353,614 | 425.6 → 197.7 |
| Diamond | HD night | 135.5 → 127.5 | 393,762 → 342,838 | 425.6 → 197.7 |
| Diamond | Low day | 77 → 75.5 | 122,451 → 122,701 | 380.9 → 153.0 |
| Diamond | Low night | 77.5 → 76.5 | 116,869 → 117,929 | 380.9 → 153.0 |
| Diamond | Ultra day | 292 → 248 | 1,194,379 → 829,533 | 490.0 → 260.7 |
| Diamond | Ultra night | 340.5 → 288 | 1,783,006 → 1,038,001 | 522.1 → 292.7 |
| V&V | HD day | 190 → 160.5 | 651,870 → 436,796 | 443.2 → 205.0 |
| V&V | HD night | 202 → 165.5 | 618,655 → 429,242 | 443.8 → 206.0 |
| V&V | Low day | 100.5 → 73 | 181,660 → 98,714 | 360.4 → 118.6 |
| V&V | Low night | 98.5 → 80 | 157,692 → 94,818 | 360.9 → 119.0 |
| V&V | Ultra day | 335.5 → 259.5 | 1,426,287 → 726,136 | 517.1 → 273.9 |
| V&V | Ultra night | 300.5 → 249.5 | 1,136,999 → 744,786 | 526.9 → 274.8 |
