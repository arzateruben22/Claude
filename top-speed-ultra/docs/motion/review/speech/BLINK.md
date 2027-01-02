# Blinking during a vowel

The comparison in [the first sample](overlap.png) shows Jordy at 2.2 m on the original printed atlas. The upper row shows the eyes open. The middle row uses the six-shape face before the blink fix. The bottom row uses the same pose with the blink fix. The six active cues are A, E, O, F, S and M. M presses the lips together and the other five use the open mouth art.

The old draw picked the blink expression for the entire face. That expression has a smile, which closed the mouth in the middle of a vowel. The new draw keeps the talk row and takes just the upper half of the face from the existing blink expression. The texture lookup uses the derivatives before the row change. That prevents an artificial change in texture detail at the boundary. The same shader handles open and closed eyes. There is one shared scalar uniform per face, no new texture, no new per-frame object and no new draw.

The test starts a sustained A and waits for the first natural blink. For Jordy that happened on tick 208 at 60 Hz and the eyes reopened on tick 215. The test samples all seven mouth states during the blink using zero-duration pose updates and samples them again with the eyes open. The camera follows the head at a constant relative angle. Ambient light stays fixed. Pixel differences use the mean absolute RGB change of at least 24 on a 0–255 scale.

| Camera distance | Maximum changed lip pixels before | After | Minimum changed eye pixels after |
| --- | ---: | ---: | ---: |
| 1.6 m | 502 | 0 | 1,758 |
| 2.2 m | 276 | 0 | 943 |
| 3.0 m | 158 | 0 | 511 |

All 21 comparisons pass. The control using the earlier face failed 15 of 21. Those 15 were every open-mouth pose. Rest and pressed lips already used the closed art. The strip above the mouth showed no changed pixels at this threshold across all 21 checks. Each render used one draw and one program.

The test uses Chromium software WebGL. It does not measure phone performance, follow a live voice, or include sculpted heads and guest faces that have separate systems.

A second render checked Danny, Tyrone, Leila, Kate, Jessica and Chadaline with the same lens at 2.2 m. blink-others.png compares eyes open and shut for each of A, E and O. A fourth silent control for each actor is included in other-check.log. All 24 comparisons pass. The mouth region changed by zero pixels at the threshold while at least 885 pixels in the eye region changed. The six actors shared one compiled program.

[Six other printed faces](blink-others.png) repeated the same check at 2.2 m for rest, A, E and O. All 24 passed. The smallest number of visibly changed pixels around the eyes was 885. There were zero visibly changed lip pixels at that threshold. The sheets were reused as drawn. [Results for all 45 samples and the earlier error](blink.txt).
