# Cometa • east service window

[Counter46 on the left and service52 on the right](cometa-service-comparison.jpg) • [All eight close and walk views](cometa-service-light.jpg)

[Noon below night](cometa-pickup-review.jpg) • [Control at night](service/guest50/hatch-night.png) • [Revised night](service/serve52/hatch-night.png) • [Control at noon](service/guest50/hatch-noon.png) • [Revised noon](service/serve52/hatch-noon.png)

Read the studies from left to right. They share the same street mesh, shader pipeline, camera and controlled lighting. Traffic, the full sky and the main renderer's planar mirror are absent.

1. The lamp reaches the ledge, but the customer and attendant are missing.
2. One visitor has moved from the terrace. The guest faces a blank window.
3. The attendant wears the cream cap and teal uniform. Both people face the wrong way. The apron now has joints spaced 1.34 m apart.
4. The customer turns towards the serving pane and the attendant faces the customer. At noon the cap remains visible in the shade. At night the spill softens the edges of the dark recess. Beyond the counter, the side glazing still repeats a bright horizontal band.

The customer is in the existing crowd batch. The attendant is drawn inside the existing window shader. At 1.118 m from the wall, the customer leaves 0.802 m behind a 0.31 m body radius. The doorway stays clear. The closed-street shader matches counter46. The guest count and the 1,656 bytes of instance data are unchanged. In the test scene, night and rain took 13 calls with 84,338 triangles. Noon and golden hour took 14 calls with 84,404 triangles. Both noon and night counts matched counter46 in the same camera.

## Provisional block review

The wider scores come from the prior independent assessment of six views across Harbor, the earlier 36 mph drive and later close studies. The latest studies address the service window only. I am retaining those wider scores until the street is checked in the game again.

| Category | Score out of ten | Remaining issue |
| --- | ---: | --- |
| Street geometry | 8.0 | Kerbs and turning bays are still estimates. |
| Crossroads | 7.5 | Low sun obscures some stripes. Pedestrian signal heads are missing. |
| Building form | 8.0 | The motel wings repeat. |
| Depth and detail | 7.3 | The service window reads better, but the main glass repeats. |
| Materials | 6.5 | The apron now has scored concrete. The canopy still looks too clean. |
| Day light | 6.9 | Check the new visor shadow under the game's sun. |
| Golden hour | 7.3 | The opposing shopfronts lose contrast. |
| Night | 6.8 | Check the warmer service recess against the full street. |
| Wet | 6.1 | Bright orange and pink reflections cover the verge in camera 04. |
| Life | 6.1 | The counter now has an exchange. The long court is still sparse. |
| Reads at speed | 6.8 | The mirror hid the sign in the 36 mph drive. Faster rendered passes remain outstanding. |
| Frame rate | NOT PROVEN | No device run. Slow CPU updates remain. |

## Verification

The geometry checks rejected a blocked door, floating feet, a shelf collision and a reversed heading. Relative to the guest-only control, 2,434 pixels in the attendant area changed by nine or more code values in at least one channel at night. At noon 986 did. The joint sample had 2,330 changed pixels under both lights. Comparing the control with itself failed as expected. These are visibility checks, with placement judged from the views above.

A separate [CPU streaming check](corridor52.txt) ran 12 complete legs at 60, 120 and 200 mph in both directions and detail tiers. All 90,282 road checks at 15,460 positions found a live tile, including samples through 100 m ahead. All 1,020 activated geometries were disposed and no standby geometry remained. The test caught 11 planted failures. Of 84 CPU updates over 50 ms, 10 occurred on Retro arrivals in the surveyed section and none occurred on Ultra arrivals there. Rendering, traffic collisions, device memory and a ten-minute soak remain untested by this check.

Run from top-speed-ultra with Chromium and FFmpeg installed.

```sh
node tests/city-v2-guests.mjs
node tests/city-v2-pickup.mjs --self-test
node tests/city-v2-corridor.mjs --self-test
node tests/city-v2-corridor.mjs
node tools/city-v2/street-study.mjs --out=serve52 --match='^hatch' --lights=night,noon,golden,wet
node tests/city-v2-service.mjs --self-test --before=../../../docs/city-v2/workshop/service/guest50 --frames=serve52
```
