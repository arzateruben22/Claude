# Street lighting from the driver's seat

Harbor Boulevard, same lane and traffic seed. The brighter part of the beam covers more of the next lane. The sidewalk intentionally reflects more than the asphalt. Shop glass and skylight are brighter at night. No new lights, textures or vertices. The four JPEG pairs include a daylight control.

On the road at 375 px, mean gray level out of 255 went from 112 to 145 on Retro Low, 122 to 149 on High and 122 to 150 on Ultra. Daylight stayed at 117, 78 and 79 respectively. At 1440 px the Ultra night sample went from 119 to 154. ImageMagick sampling used `-crop 35x9+232+272 -colorspace gray -format '%[fx:round(mean*255)]' info:` or `90x8+758+380` at 1440. At 8 m the lamp attribute went from 21 to 65, at 16 m from 0 to 13. Run `node tests/anaheim-lamplight.mjs`.

## Moving Free Drive

Run `node tests/anaheim-moving.mjs before.html original` then `node tests/anaheim-moving.mjs after.html lamps original` from the game directory. The frozen pages came from `npm run build` at 075dfd95 and this change. Playwright Chromium, SwiftShader, DPR 1 with touch. These are software estimates, with moderate traffic on Harbor and at both venues. Each row gives mean calls and triangles including probe work and maximum allocated MiB for six moving frames per width. Single values apply to both builds.

| Preset | 375 calls | Triangles | Peak | 1440 calls | Triangles | Peak |
|---|---:|---:|---:|---:|---:|---:|
| Low day | 125.7 | 319,770 | 63.28 | 142.7 | 330,512 | 83.32 |
| Low night | 129.0 | 320,132 | 63.28 | 145.7 | 330,826 | 83.32 |
| High day | 159.8 | 474,570 | 166.82 | 176.0 | 489,590 | 231.96 |
| High night | 162.2 | 473,129 | 166.99 | 177.8 | 486,076 | 232.05 |
| Ultra day | 268.0 | 806,308 | 177.35 | 298.7 | 841,792 | 272.07 |
| Ultra night | 270.3 | 804,983 | 177.55 | 300.3 | 838,677 | 272.17 |
