# An offline device run

[Follow the owner's checklist](../../../owner-refs/briefs/iphone-test.md). In Settings → Graphics tap the Graphics label above the quality options five times. The hidden option starts a new I-405 North run. The memory counter is opt-in, and its total omits non-WebGL allocations. The frame time hint compares the first and last two minutes of a complete run. It cannot measure device temperature.

## Browser check

Freeze each `npm run build` output separately. Run `node tests/device-test.mjs <before.html> --before` and `node tests/device-test.mjs <after.html> --full` at 375. Repeat the before check with `--wide` and use `--wide` alone for the 1440 stop test. The starting preference is Light traffic. The route requests Moderate without overwriting that preference.

| Settings | Original | Five taps on revised build |
|---|---|---|
| 375 × 780 | [Before](375-before.jpg) | [After](375-after.jpg) |
| 1440 × 810 | [Before](1440-before.jpg) | [After](1440-after.jpg) |

The [375 drive](375-drive.jpg) reached the [copyable report](375-report.jpg) after 600.3 s, 586 m, zero context losses and 67.5 MB peak estimated WebGL memory. These are Chromium SwiftShader results on a busy host. The simulation travelled only a short distance in ten real minutes. The 37% frame time drop is specific to that workload. It says nothing about iPhone heat, speed or battery. `node tests/drive-soak.mjs` passed all four checks.

Each original build lacked the hidden control. Both updated widths passed. At 1440, stopping early produced an incomplete report without a heat hint and returned cleanly. The per-minute results and memory counter exist only in an opted-in session.

## Combined driving load

Here are the joint results for the normal offline game with all five changes, rechecked on the final combined freeze `f108b7b88a04`. All 72 traffic frames matched. High draws held steady and the peak at 375 dropped by 9,954,960 bytes. The separate two-cycle phone check at DPR 3 passed 2/2 on each build with 284.8 → 270 MB peak and 95.4 MB after the second switch back to Low.

### Driving

Mean draws and triangles per frame, then peak estimated WebGL MiB. A single value means unchanged at the precision shown. Arrows run from base to candidate.

| View | 375 calls | Tris | MiB | 1440 calls | Tris | MiB |
|---|---:|---:|---:|---:|---:|---:|
| Low day | 124.7 | 319,414 | 63.28 | 141.7 | 330,397 | 83.32 |
| Low night | 128.0 | 319,776 | 63.28 | 144.7 | 330,711 | 83.32 |
| High day | 157.7 | 457,896 | 166.82 → 160.82 | 174.7 | 475,943 | 231.86 → 225.85 |
| High night | 161.0 | 459,042 | 166.99 → 160.98 | 176.0 | 470,703 | 231.86 → 225.85 |
| Ultra day | 265.5 → 237.2 | 802,906 → 657,414 | 177.35 → 167.86 | 296.7 → 268.3 | 840,601 → 695,108 | 271.98 → 252.62 |
| Ultra night | 268.8 → 240.5 | 804,167 → 658,675 | 177.55 → 168.06 | 297.8 → 269.5 | 835,759 → 690,267 | 271.98 → 252.62 |

## Device test change alone

The opt-in session instruments allocations. With the hidden test inactive, all 72 moving frames matched and the 375 peak was unchanged. This table compares the phone PR on its own against the same base.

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
