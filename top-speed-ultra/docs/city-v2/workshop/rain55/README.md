# Harbor 04 at night

[Full comparison](comparison.jpg) · [Numerical review](paired55.log) · [Original game captures](service52-final55/) · [Revised game captures](wet54-final55/)

The upper pair is clear. The lower pair is rainy. The original is on the left. The revised road mask is on the right. Look at the ground between the pole and the diner. Its rain reflection previously continued across the grass. The new edge follows the street, although an orange strip still runs along the curb.

## Why these shots passed

The previous six settling frames left a clear reflection on the car in the rain. This repeat kept both original production builds and the same checks. Four fresh browser runs allowed 23 frames apiece, enough for the vehicle probe to renew twice. Its readback was valid in every case. The rainy poses match between builds. The largest distance across matching dry and wet stations was about 0.00000121 m against a 0.0001 m tolerance. This checks a settled scene. It leaves the game's transition timing unchanged.

The wet verge sample fell from 42.81% warm pixels to zero. Beside the pole the fraction went from 52.90% to zero. The wet lane mean RGB went from (22.74, 49.70, 92.89) to (22.84, 49.87, 93.16). Both clear captures took 362 calls, 882,318 triangles and an estimated peak of 192.8 MiB. Both rainy captures took 367 calls, 919,570 triangles and 193 MiB. These are camera measurements. The high speed and physical phone checks are separate.

## Repeat

Run the following from the game directory with each build (service52 and wet54) in a fresh browser per capture. Set CITY_CHROME to the local browser wrapper. Use one software rendering thread for clear, two for rain.

```sh
LP_NUM_THREADS=1 node tools/city-v2/camera.mjs --set="$build-dry55" --game="tests/out/city-v2/$build/dist/top-speed-ultra.html" --match='^harbor-04-night-ultra-wide$' --frames=23 --probe-log
LP_NUM_THREADS=2 node tools/city-v2/camera.mjs --set="$build-rain55" --game="tests/out/city-v2/$build/dist/top-speed-ultra.html" --match='^harbor-04-wet-ultra-wide$' --frames=23 --probe-log
```

Copy each build's dry and wet image and JSON pairs into its own final55 folder under tests/out/city-v2. Run `node tools/city-v2/verge-review.mjs service52-final55 wet54-final55 --self-test`. The checks passed, including rejection of a stale key, an invalid read and an offset camera.
