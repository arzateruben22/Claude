# Get out and Drive

On the frozen 3b8b1492 rebase the 375 px Retro Low staged check passed the 250 ms script limit in all four directions. The command still exited 1 on raw display gaps. Across 624 observed ticks the 98 handoff frames had 31–32 live vehicles, zero held, repeated or covered frames and both parked poses restored.

|Site|Earlier callback peak, out / back (ms)|Rebased peak, out / back (ms)|Raw gap, out / back (ms)|
|---|---:|---:|---:|
|Taproom|243.5 / 311.4|85.6 / 61.7|2,733.3 / 7,649.7|
|Vega & Vinnie’s|294.9 / 434.4|116.3 / 58.8|2,549.9 / 4,533.1|

The largest synchronous pixel read took 7,632.1 ms. The earlier measurements used a shared CPU. The final run reserved three cores for capture. This verifies a passing callback run under those conditions. It cannot establish device timing or a controlled speedup.

Read each row left to right, top to bottom. Above the cyan rule the player gets out. Below it they return to the car. Navy cells pad the last row in each direction. No samples are omitted. The pavement texture changes at the scene boundary. The JPEGs show sequence only, so use the raw gap numbers to assess timing.

Reproduce after `npm run build` with `node tests/anaheim-park.mjs --staged --quality=low --style=retro`. Each click happens outside the animation callback batch. The script readout covers all frame callbacks in a tick. Display time includes the test's synchronous canvas readback on SwiftShader. Neither check has a timing exemption. No iPhone measurement.
