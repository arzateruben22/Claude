# Driving feel and scored performance

12 December 2026, Pacific time. These isolated runs compare the frozen game at `3a35f99` with the handling changes through `7bae6ce`.

| Before | After |
| --- | --- |
| ![GT before suspension changes](before.png) | ![GT after suspension changes](after.png) |

Both frames show the Rossini GT on I-405 North at 1,000 m, clear day, 45 m/s, 0.2 seconds into a fixed braking and cornering load. Standard Low, 390 × 844 CSS pixels. Each frame used 393 draw calls and 279,985 triangles.

## What changed

Touch steering gives finer corrections at speed and keeps full lock. The pedal reaches emergency pressure sooner. Rear ABS eases off when the tail starts to slide. The suspension responds sooner and impacts move the camera along a repeatable path.

| Measurement at 60 Hz | Before | After |
| --- | ---: | ---: |
| Steering from a 7 px drag at 60 m/s | 10% | 6.83% |
| Release from full lock at 60 m/s | 233 ms | 133 ms |
| Full brake input | 233 ms | 167 ms |
| Mean stop from 60 mph across six cars | 28.38 m | 27.83 m |
| Largest camera step after impact | 38.10 mm | 15.96 mm |
| Time to 90% of braking pitch | 267 ms | 233 ms |

At handling 0.35, hard braking into a turn reduced worst slip from 11.03° to 10.13°. The cars shed 0.14 m/s less speed in one second. At 120 Hz the largest Ultra vibration step rose from 1.75 to 1.84 mm, while RMS fell from 0.80 to 0.49 mm.

A yaw cap alone lost 12 of 144 catches. Starting recovery earlier kept all 240 catches across five profiles and two physics rates. GT Sim peak low-speed yaw acceleration fell from 2,660 to 529°/s².

## Rule 3a and verification

The original harness treated the AWD Rovente as an earnable rear-drive car. Testing both modes exposed a real scored Hypercar advantage. Its 120-second browser speed fell from 230.096 to 229.081 mph, matching the Tempesta and Rovente. Free Drive speed stayed unchanged. The existing earnings formula raised the Hypercar’s distance cap from 102.489 to 103.502 m/s, matching the Rovente.

Dynamics passed/failed counts were 2,004/11 originally, 2,556/10 with expanded coverage before the fix, 2,576/0 after tune parity, 2,876/0 after yaw changes and 2,984/0 finally.

Raw evidence lives under `tests/out/finish/dynamics/`. Recheck the frozen builds from the game directory using headless Chromium with SwiftShader.

```sh
node tests/dynamics.mjs
root=tests/out/finish/dynamics
for build in before camera
do
  node control/gfx/driver-motion-2026-12-12/measure.mjs \
    "$root/$build/top-speed-ultra.html" "$root/recheck-$build"
done
```

These controlled measurements exclude live traffic and hardware frame timing.
