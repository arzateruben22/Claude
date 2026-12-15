# Packed venue rendering

The two 375 px Ultra peaks fell below 300 MiB in these scenes. Wide Ultra remains expensive. The taproom patio went from 487 draws and 3,789,011 triangles at worst to 429 and 2,955,395 on the phone. On desktop the peaks were 508 → 468 and 3,835,607 → 3,297,693. The sports bar went from 436 → 428 draws and 1,089,744 → 988,112 triangles at 375, 452 → 450 and 1,212,890 → 1,096,558 at 1440.

Exact corner reuse saves 31% in the taproom geometry test. The walking camera sees only in-frame instances. Other cameras keep the full batch. Static geometry is clipped for each light. Two wide HD samples originally cost an extra five draws and one draw. Joining pavement, wall and steel batches kept every matched HD frame at or below baseline, with the original Low shadow ranges. Fullscreen effects no longer reserve unused depth or multisample storage. HD and Ultra still render the scene with 4× MSAA. Touch Ultra trades some shadow sharpness for memory (3072² and 2560² sun maps, same 88 m reach). Desktop stays at 4096².

## Reproduce

Build `075dfd95` and this branch separately. After `npm run build` copy dist to a fresh folder. Add copies of dist/onfoot after `npx vite build --config src/onfoot/vite.config.ts` and dist/sportsbar after `npx vite build --config src/onfoot/vite.sportsbar.config.ts`. Keep all three outputs per revision. Run `node tests/venue-moving.mjs <folder> <tag>` on each and `node tests/venue-compare.mjs <before-tag> <after-tag>`. Run `node tests/venue-batches.mjs` for the buffer, shadow and visibility checks.

Playwright, Chromium SwiftShader estimates, DPR 1. Saturday 17:00 and 21:00. Each camera moves 25 cm in two frames. The taproom hall and patio use Packed with 27 or 29 guests. The sports bar doorway uses its normal full open roster of 60 people. It has no separate Packed selector. Each row shows mean renderer calls and triangles, then peak estimated allocation in MiB, including resident allocations after quality changes. JPEGs show the second frame. The 1440 baseline taproom capture was repeated with a longer frame watchdog after a timeout.

### Diamond Boulevard

| Preset | 375 calls | Triangles | Peak | 1440 calls | Triangles | Peak |
|---|---:|---:|---:|---:|---:|---:|
| LOW day | 98.2 → 84.8 | 247,603 → 184,729 | 186.0 → 146.8 | 107.2 → 96.2 | 253,855 → 201,206 | 280.1 → 170.2 |
| LOW night | 95.2 → 83.8 | 238,554 → 180,385 | 187.8 → 148.3 | 103.2 → 94.2 | 242,515 → 196,668 | 281.9 → 172.4 |
| HD day | 154.2 → 140.2 | 501,152 → 395,554 | 263.6 → 201.4 | 161.2 → 153.5 | 510,988 → 435,588 | 450.3 → 277.5 |
| HD night | 158.2 → 142.8 | 517,675 → 420,908 | 265.0 → 202.9 | 167.2 → 158.0 | 513,608 → 459,616 | 451.0 → 278.9 |
| ULTRA day | 317.5 → 283.5 | 2,041,276 → 1,398,682 | 351.8 → 248.2 | 342.5 → 313.5 | 2,107,447 → 1,603,067 | 531.9 → 403.2 |
| ULTRA night | 421.8 → 371.8 | 2,890,138 → 2,211,310 | 385.4 → 281.8 | 444.2 → 405.2 | 2,919,106 → 2,423,230 | 563.9 → 436.8 |

### Vega & Vinnie's

| Preset | 375 calls | Triangles | Peak | 1440 calls | Triangles | Peak |
|---|---:|---:|---:|---:|---:|---:|
| LOW day | 98.5 → 94.5 | 164,938 → 141,322 | 180.3 → 132.4 | 109.5 → 108.5 | 193,191 → 166,279 | 223.3 → 152.5 |
| LOW night | 104.5 → 100.5 | 163,106 → 142,570 | 180.7 → 132.9 | 113.0 → 112.0 | 171,324 → 153,688 | 223.8 → 152.9 |
| HD day | 184.0 → 180.0 | 352,635 → 301,407 | 271.9 → 227.9 | 195.0 → 194.0 | 413,872 → 355,706 | 412.4 → 299.6 |
| HD night | 191.0 → 187.0 | 347,055 → 302,377 | 272.0 → 228.1 | 199.5 → 198.5 | 364,177 → 326,329 | 412.7 → 299.9 |
| ULTRA day | 416.5 → 408.5 | 1,088,902 → 986,446 | 415.2 → 290.9 | 439.5 → 437.5 | 1,211,376 → 1,095,044 | 585.5 → 463.9 |
| ULTRA night | 425.0 → 417.0 | 1,075,316 → 986,348 | 416.1 → 291.8 | 442.0 → 440.0 | 1,109,946 → 1,034,250 | 586.3 → 464.6 |

## Other checks

The same 72 moving Free Drive frames as the lighting report matched exactly with the final venue code. Mean calls including reflections and triangles were 135.8 and 325,310 on Low, 169 and 480,841 on High, 284.3 and 822,940 on Ultra. 375 / 1440 peaks held at 177.55 / 272.17 MiB. The separate 390 × 844 Low night check fell from 92 calls and 207,312 triangles to 73 and 113,975.

The DPR 3 driving phone check passed 2/2 on base and final with `--phone-seed`, 284.3 and 284.8 MB on both. The earlier venue prototype reached 288.5 MB. In the Low crowd test, peak calls / triangles went from 130 / 244,719 to 129 / 236,092 landscape and 114 / 247,379 to 112 / 178,219 portrait.

The sports bar Low parking stall now fits its 844 × 390 budget (112 calls, 184.6k → 161.4k triangles against 177.8k). Other views still fail. The HD door, for example, held 139 draws and fell from 294.0k to 280.6k triangles against a limit of 94 and 174.4k. See the round log for the full test totals. Proposed 3a score 6/8.
