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

Use one isolated build per source revision. Run the same argument list on each, changing the set name and path. The camera holds the car at the standard station. It reads the game's reflection key after the screenshot.

```sh
node tools/city-v2/camera.mjs --set=service52-04 --game=tests/out/city-v2/service52/dist/top-speed-ultra.html --match='^harbor-04-(night|wet)-ultra-wide$' --frames=6 --probe-log
node tools/city-v2/camera.mjs --set=wet54-04 --game=tests/out/city-v2/wet54/dist/top-speed-ultra.html --match='^harbor-04-(night|wet)-ultra-wide$' --frames=6 --probe-log
node tools/city-v2/verge-review.mjs service52-04 wet54-04 --self-test
```

The sample windows were fixed from the earlier proof21 captures before rendering either new pair. The lane remains a control. Warm pixels have red above 125 and a red-minus-green difference above 40. In that earlier wet shot, 44.27% of the 29,109 verge pixels met both conditions, as did 35.96% of the 11,712 pixels near the lamp. In the dry view both samples measured zero. The comparison script rejected a simulated stale weather key, invalid reflection data and a quarter-metre camera shift.
