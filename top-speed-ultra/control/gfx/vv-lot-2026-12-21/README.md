# Vega & Vinnie’s · walk from the back door

Ultra graphics sold separately. Included with the Founder Edition. These are internal test captures.

Compare each before and after pair. The top row looks out from the back door. The bottom row shows the view from Claudina Court. Day is on the left, night on the right. The original frames are from `e07d412a`. The revised walk uses `3c74d98d` and the revised drive uses `4e92ec76`. The difference between those two revisions is the on-foot light color.

| Preset and width | Relative luminance at 21:00 before | After | Change |
|---|---:|---:|---:|
| Retro Low 375 | 0.08025 | 0.09084 | +13.2% |
| Retro Low 1440 | 0.06194 | 0.07052 | +13.8% |
| Ultra 375 | 0.05976 | 0.07055 | +18.0% |
| Ultra 1440 | 0.04537 | 0.05426 | +19.6% |

The camera and foreground sample are fixed. The test decodes each JPEG, converts the pavement patch to linear light and rejects any decrease. The original walking reference is required in `tests/out/vv-court/before/`. Freeze both builds before repeating on another revision.

```sh
npm run build
cp dist/top-speed-ultra.html tests/out/court-game.html
npx vite build --config src/onfoot/vite.sportsbar.config.ts
node tests/vv-court.mjs --view=drive --html=tests/out/court-game.html --tag=after
node tests/vv-court.mjs --view=walk --html=dist/sportsbar/sportsbar.html --tag=after --reference=before
npm test -- --only=venue-phone
```

The marked crossing, double-sided signs and parked cars share the original shadow and light passes. The widest comparison uses a desktop-sized buffer. Measure phone peaks in a fresh 393 × 852 DPR 3 trip, since resizing a running browser retains its previous high-water mark. All results use Chromium and SwiftShader.
