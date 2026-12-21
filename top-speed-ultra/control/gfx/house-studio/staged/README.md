# Get out and Drive

On the frozen 3b8b1492 rebase, the 375 px Retro Low staged check passed the 250 ms script limit in all six directions. The command still exited 1 on raw display gaps. All three vehicles returned to their exact parked poses. Across 981 observed ticks the 147 handoff frames had 31–32 live vehicles and zero held, repeated or covered frames.

|Site|Earlier callback peak, out / back (ms)|Rebased peak, out / back (ms)|Raw gap, out / back (ms)|
|---|---:|---:|---:|
|Taproom|325.7 / 677.4|61.6 / 48.9|2,716.4 / 6,499.7|
|Vega & Vinnie’s|695 / 364.1|228.9 / 57|2,149.9 / 4,149.8|
|Orangewood Studio|184.6 / 368.8|43.7 / 22.2|2,100 / 4,649.8|

The largest synchronous pixel read took 6,491 ms. The earlier measurements used a shared CPU. The final run reserved three cores for capture. An earlier contended run with the staging changes reached 753.3 ms. These measurements establish one passing callback run, with no controlled speedup or device pacing claim.

Read each row left to right, top to bottom. Above the cyan rule the player gets out. Below it they return to the car. Navy cells pad the last row in each direction. No samples are omitted. The pavement texture changes at the scene boundary. The JPEGs show sequence only, so use the raw gap numbers to assess timing.

Reproduce after `npm run build` with `node tests/anaheim-park.mjs --staged --quality=low --style=retro`. Each click happens outside the animation callback batch. The script readout covers all frame callbacks in a tick. Display time includes the test's synchronous canvas readback on SwiftShader. Neither check has a timing exemption. No iPhone measurement.
