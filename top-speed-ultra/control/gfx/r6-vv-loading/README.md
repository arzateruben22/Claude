# Vega & Vinnie’s arrival art

The illustration adapts the owner's storefront picture with the game's own player as the foreground reference. The white shirt, khaki shorts, block silhouette and printed face come from the on-foot character and guest designs. The OC mark, title, status and progress stay live. Wide screens frame the character and venue sign to the right of the title. The new inline WebP weighs 32,322 bytes at 480 × 720, down from 33,776 at 480 × 690. Its decoded area is 14,400 pixels larger, about 56 KiB at four bytes per pixel.

The change is confined to the existing loading screen. It adds no stop, overlay, texture, model or draw to a drive or walk. With the round 6 walking change, seamless entries keep the animated camera. Use the bar’s standalone page to see this artwork.

## Reproduce

Run `npx vite build --config src/onfoot/vite.sportsbar.config.ts` then `node tests/venue-loading.mjs`. Set `BAR_HTML` to check a frozen copy and `LOADING_OUT` to choose the screenshot directory. The test pauses at the real 42% stage with reduced motion. It verifies inline decoding, the title and logo bounds, the progress text, spacing and the screenshot size. Chromium used SwiftShader. This is a layout test and does not measure hardware performance.

## Results

Frozen `668e82a3` and the new build both passed 4/4. The first baseline attempt timed out during screenshot capture. Restoring the native animation scheduler after pausing the load step and allowing 120 seconds for a screenshot fixed the capture. Both single-file builds succeeded. The driving HTML dropped from 13,790,413 to 13,788,462 bytes. The standalone bar dropped from 2,635,449 to 2,633,498 bytes.

| Viewport | Before | After |
| --- | --- | --- |
| 375 × 812 | [Original](375-before.jpg) | [Driver](375-after.jpg) |
| 390 × 844 | [Original](390-before.jpg) | [Driver](390-after.jpg) |
| 812 × 375 | [Original](812-before.jpg) | [Driver](812-after.jpg) |
| 1440 × 810 | [Original](1440-before.jpg) | [Driver](1440-after.jpg) |

The driver’s face and complete sign remain visible at each size. All JPEGs use quality 80, largest 106,493 bytes. No score change.
