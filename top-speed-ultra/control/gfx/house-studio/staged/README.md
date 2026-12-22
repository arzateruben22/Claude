# Get out and Drive

On the frozen 79665608 rebase, the 375 px Retro Low staged check passed the 250 ms script limit in all six directions. The command still exited 1 on raw display gaps. All three trips restored the parked pose. Across 985 observed ticks the 147 handoff frames had 31–32 live vehicles and zero held, repeated or covered frames.

|Site|Earlier callback peak, out / back (ms)|Rebased peak, out / back (ms)|Raw gap, out / back (ms)|
|---|---:|---:|---:|
|Taproom|325.7 / 677.4|63.1 / 46.4|2,816.6 / 9,549.6|
|Vega & Vinnie’s|695 / 364.1|82.5 / 70.2|2,099.9 / 4,616.4|
|Orangewood Studio|184.6 / 368.8|51.9 / 37.1|2,166.6 / 5,033.1|

The largest synchronous pixel read took 9,537 ms. The final capture used three CPU cores. Earlier shared runs include a 753.3 ms callback peak on an intermediate build. These timings cannot establish a controlled speedup or device pacing.

Read each row left to right, top to bottom. Above the cyan rule the player gets out. Below it they return to the car. Navy cells pad the last row in each direction. No samples are omitted. The pavement texture changes at the scene boundary. The JPEGs show sequence only, so use the raw gap numbers to assess timing.

Reproduce after `npm run build` with `node tests/anaheim-park.mjs --staged --quality=low --style=retro`. Each click happens outside the animation callback batch. The script readout covers all frame callbacks in a tick. Display time includes the test's synchronous canvas readback on SwiftShader. Neither check has a timing exemption. No iPhone measurement.
