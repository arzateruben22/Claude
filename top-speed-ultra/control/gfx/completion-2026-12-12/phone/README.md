# Main menu at 375 px · December 12, 2026 Pacific

At 120% text the selected Rossini GT label clipped its checkmark. In landscape, the character button entered the right inset by 30 px, and the personal best and goals buttons overlapped Start. The car name and header also lost contrast against the scene.

The car list now gives each label enough width inside its existing horizontal scroller. Landscape uses three visible cars and a separate column for Bests and Goals. Compact header links leave the character button inside the safe area. A gradient behind the text moves with the menu. The menu keeps its existing colours, controls and art.

## Frozen builds

| Single-file game | Commit | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| Before | `3ed4b80` | 13,525,451 | `455fab0b73a1c32351b5c4f663c4a4b708d7f420d4a8db49a785339df905923d` |
| After | `c5b9a5c` | 13,526,594 | `9180e30f109af049553580c903447ba6a210df8a871f6a03cc1e217286292d78` |

The after build includes the offline Club changes. The CSS alone added 1,132 bytes over that build. `npm run build` passed and emitted Vite’s large-chunk warning.

## Measurements during initial loading

The [baseline](before-report.json) and [after report](after-report.json) contain one entry per capture. Each checks the size of controls, hidden horizontal overflow greater than two pixels, the existing safe-area test, the area where Start intersects Bests or Goals, and the contrast of visible text.

| Measurement across 12 menu states | Before | After |
| --- | ---: | ---: |
| Car labels with hidden overflow | 8 | 0 |
| Controls inside the right inset | 4 | 0 |
| Maximum intrusion | 30 px | 0 px |
| Controls under 44 × 44 CSS pixels | 0 | 0 |
| States with Start intersecting Bests or Goals | 6 | 0 |
| Largest intersection | 2,551 px² | 0 px² |
| Smallest portrait gap from Start to tabs | 108 px | 108 px |
| Text samples below 4.5 to 1 | 31 of 248 | 0 of 246 |
| Lowest measured contrast | 1.00 to 1 | 5.98 to 1 |

All 12 after states passed the assertions. Changing the layout changes the number of samples in the viewport. These counts refer to rendered text runs, so one label can appear in several states. A separate diagnostic with the React menu, Pursuit selected and a blank scene also passed 12 layout checks. Its measurements are excluded from the table.

The attract camera advanced slightly differently before each hold. Some showroom thumbnails were still loading, and the held 3D scene cleared on rotation. For a direct visual comparison, I ran the same checks again with a fixed camera.

## Fixed camera · December 13, 2026 Pacific

The first attempt matched the road, distance, position and rotation, but the two saved fields of view differed by 1.21° because the camera was still easing. The new run sets the field of view to 76° before the camera update, waits for the first three car thumbnails and draws the road again after rotation. It uses clear daylight on I-405 North at 5,514.705 m in lane 1 with traffic seed 405.

All four [pairs of camera readings](poses.json) matched exactly. The [fixed baseline](fixed-before-report.json) had 41 of 248 text samples below 4.5 to 1. In the [fixed after run](fixed-after-report.json), all 12 states passed, with zero of 246 below threshold and a minimum of 5.94 to 1. Road backgrounds affect the contrast measurements. The layout results match the table above in both runs. The original images for these comparisons are in `tests/out/second/fixed-{before,after}-home-*.png`.

## Captures with the fixed camera

| 120% text | Before | After |
| --- | --- | --- |
| Dark, portrait | ![Before, dark](before-home-portrait-dark-120.png) | ![After, dark](after-home-portrait-dark-120.png) |
| Light, portrait, scrolled | ![Before, light](before-home-portrait-light-120-end.png) | ![After, light](after-home-portrait-light-120-end.png) |
| Light, landscape | ![Before, sideways](before-home-landscape-light-120.png) | ![After, sideways](after-home-landscape-light-120.png) |
| Light, landscape, scrolled | ![Before, Start](before-home-landscape-light-120-end.png) | ![After, Start](after-home-landscape-light-120-end.png) |

## How to repeat

Freeze each `npm run build` by copying `dist/` before the next build. Run these commands from the game directory with the two paths set to the saved single-file games.

```sh
proof=control/gfx/completion-2026-12-12/phone
node "$proof/menu.mjs" before "$BEFORE_HTML"
node "$proof/contrast.mjs" before
node "$proof/menu.mjs" after "$AFTER_HTML"
node "$proof/contrast.mjs" after --check
node "$proof/menu.mjs" fixed-before "$BEFORE_HTML" --fixed
node "$proof/contrast.mjs" fixed-before
node "$proof/menu.mjs" fixed-after "$AFTER_HTML" --fixed
node "$proof/contrast.mjs" fixed-after --check
node "$proof/poses.mjs" > tests/out/second/poses.json
```

The script writes screenshots and measurements to `tests/out/second/`. Playwright runs headless Chromium with `--use-angle=swiftshader`, touch, 1× pixel density, reduced motion, and the low preset. The run uses I-405 North, day, clear weather and light traffic. Free Drive is selected and the scene is held at the main menu. The script verifies Auto with each emulated system theme, using version 7 settings because version 6 migrates Auto to Dark. Portrait uses 375 × 812 with 59 px above and 34 px below. Landscape uses 812 × 375 with 59 px per side and 21 px below. Both orientations are checked at original text size, 120% text and 120% scrolled to the end.

The contrast check pairs each screenshot with a second one at the same position with text fill and shadows removed. It identifies glyphs with at least half coverage and compares the intended foreground at its CSS opacity with the background beneath it, using WCAG relative luminance. The report lists text without reliable samples, including the gradient ULTRA logo and the SVG route shield. The shield’s white on #1d4fa8 gives 7.68 to 1 from its fill colours. At 120% in landscape, Founders’ Road sits below the visible portions of the sheet until scrolled. The check samples that label at the end of the scroll. These checks cover the rendered menu states on Chromium. Actual iPhone Dynamic Type, all possible road backgrounds and physical notch behaviour remain device checks.
