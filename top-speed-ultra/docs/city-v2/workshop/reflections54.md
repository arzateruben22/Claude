# West Orangewood Avenue • camera 04

In the earlier rain view, light from Cometa spread over the grass as if it were a puddle. The shader identified grass by comparing green and red. Where the ground mesh blends from green into straw, the colour test can mistake bare soil for wet asphalt.

The revised Ultra shader identifies the ground from its existing height and paving attributes. On the concrete walk, it varies the reflected light by position. The initial correction missed the sidewalk because its normal points down and the material draws both faces. The current check accepts both directions. The change uses the existing shader and the existing mesh.

## Controlled WebGL measurements

The test used the actual surveyed tile and street shader at night. It compared a black reflection input with a uniform red one while holding the camera still. Each value is the mean absolute change of the red channel across 4,096 pixels on a scale of 0 to 255. All four dry controls stayed at zero. The uniform signal isolates the resistance to reflected light. The numbers do not describe brightness in the game.

| Sample at x −7818.5 | z | Old wet response | First correction | Revised |
| --- | ---: | ---: | ---: | ---: |
| Through lane | −8418.55 | 234.98 | 234.98 | 234.98 |
| Sidewalk | −8421.70 | 180.52 | 180.52 | 76.42 |
| Bare soil | −8424.20 | 186.18 | 0 | 0 |
| Bare soil | −8426.30 | 180.33 | 0 | 0 |

Run `node tests/city-v2-wet-ground.mjs` with Chromium installed. Use `--src=tests/out/city-v2/service52` for the original assembly if available. The old build fails the bare-ground check. The closed-street fragment matched the original at 84,130 bytes.

## Production comparison

[Camera 04, before at left and after at right](rain54/comparison.jpg). The top row is dry. Rain is below. Original captures, sidecars and logs for [service52](rain54/service52-04/) and [wet54](rain54/wet54-04/) come from the production renderer with the private test switch. These captures predate grid55.

Use one isolated build per source revision. Run the same argument list on each, changing the set name and path. The camera holds the car at the standard station. It reads the game's reflection key after the screenshot.

```sh
node tools/city-v2/camera.mjs --set=service52-04 --game=tests/out/city-v2/service52/dist/top-speed-ultra.html --match='^harbor-04-(night|wet)-ultra-wide$' --frames=6 --probe-log
node tools/city-v2/camera.mjs --set=wet54-04 --game=tests/out/city-v2/wet54/dist/top-speed-ultra.html --match='^harbor-04-(night|wet)-ultra-wide$' --frames=6 --probe-log
node tools/city-v2/verge-review.mjs service52-04 wet54-04 --self-test
```

The sample windows were fixed from the earlier proof21 captures before rendering either new pair. The lane remains a control. Warm pixels have red above 125 and a red-minus-green difference above 40. In that earlier wet shot, 44.27% of the 29,109 verge pixels met both conditions, as did 35.96% of the 11,712 pixels near the lamp. In the dry view both samples measured zero. The comparison script rejected a simulated stale weather key, invalid reflection data and a quarter-metre camera shift.

## Camera 04 findings

The orange and pink pool beside the diner is gone from the soil. The concrete now has a broken reflection in the rain, and the asphalt still picks up the red curb light. The bright patch under the pole and the narrow bright stripe along the curb still stand out. Dry views preserve the dark planting strip and the lit pickup counter.

| Rain sample | Original | Revised |
| --- | ---: | ---: |
| Warm verge pixels | 50.12% | 0.00% |
| Warm pixels near pole | 35.19% | 0.00% |
| Lane mean RGB | 20.07, 46.82, 89.59 | 19.92, 46.52, 89.10 |
| Draws | 353 | 353 |
| Triangles | 782,912 | 782,912 |
| Estimated peak GPU memory | 193 MiB | 193 MiB |

[Fixed-window measurements](rain54/samples.txt) • [Original capture log](rain54/service52-04.log) • [Revised capture log](rain54/wet54-04.log)

**Both strict checks failed.** The two wet captures each had rain, wetness 1, and the same stale clear-night vehicle probe key at step 5. The cross-weather check rejected both. The two wet positions also differed by 0.116 mm in x and 0.00025 mm in z. Dry positions matched exactly. The separate same-weather script prints the sample statistics before rejecting unequal coordinates. To reproduce from the archive, run `node tools/city-v2/ground-readback.mjs` from top-speed-ultra with FFmpeg installed. The expected nonzero result preserves the mismatch.

The vehicle probe feeds the car, trim and traffic materials in Game.probeMaterials. The street uses a separate planar light reflection in Mirror.ts and the urbanMirror sampler in StreetMesh.ts. These observations support the controlled soil test above. They cannot certify a settled vehicle reflection, identical full frames, or phone performance. A future whole-frame check needs a complete new probe cycle after changing the weather and an exact station match.

## Settled captures

[The four repeat captures](rain55/README.md) passed the original pose and reflection checks with 23 settling frames. The six-frame results above remain the record of the first attempt.
