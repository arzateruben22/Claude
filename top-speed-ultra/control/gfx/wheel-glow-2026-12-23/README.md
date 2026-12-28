# The bright square on the wheel at night, 2026-12-23

`before-after.jpg` (Ultra graphics, sold separately): the OC Hypercar on I-405 North at night, wheel turned left about 35 degrees.

- What it was: one pixel on the small controls by a spoke (the roller and pad), up to thousands of times brighter than white at some angles. The glow
  effect spread that one pixel into a hard-edged square, white or amber by which light it caught.
- It is already fixed: since d0fa446c9 (2026-12-22, for flashes on the streets) what feeds the glow is capped. The first two pictures
  are today's build with that cap taken out; the third is today's build as it is, on a frame with a pixel at 872 times white.
- What is left: now and then a single white pixel there. No code was changed for this.
- Tempesta: the same kind of pixel was measured (138 times white, on the tach's hub), and no square with the cap in.
- The three pictures are different moments of the same drive: the bright pixel comes and goes from frame to frame.
