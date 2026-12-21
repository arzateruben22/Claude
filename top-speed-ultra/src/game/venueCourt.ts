// The approach and the walking lot use the same painted line and mast signs.
// Positions are game metres. A zero height follows each scene's own asphalt.
import { BAR_POLES, barGame } from './anaheim/VenueLots';

type Panel = (colour: number, lit: boolean, a: number[], b: number[], c: number[], d: number[]) => void;

export function courtMarks(panel: Panel) {
  // Walk from the accessible row, clear of its signs and stops, straight to the back entrance.
  const [x, z] = barGame(7.75, 17.65);
  const startX = -6617.25, startZ = -9365.55;
  const length = Math.hypot(x - startX, z - startZ);
  const dx = (x - startX) / length, dz = (z - startZ) / length;
  const point = (u: number, v: number) => [startX + u * dz + v * dx, 0, startZ - u * dx + v * dz];
  const paint = (u: number, v: number, w: number, h: number, colour: number) =>
    panel(colour, false, point(u, v), point(u, v+h), point(u+w, v+h), point(u+w, v));
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 3; i++) paint(side * 1.25 - 0.055, i*length/3, 0.11, length/3 - 0.025, 0xebb552);
  }
  for (let i = 0; i < 12; i++)
    paint(-1.04, (i + 0.23) * length / 12, 2.08, length / 26, i % 3 === 0 ? 0xc4baa2 : 0xe4deca);

  // Slim, backlit parking blades on the median. The two faces read from opposite aisles.
  // Keep the customer sign and the illuminated venue name above the door unobstructed.
  for (const [x, z] of BAR_POLES) {
    if (z !== -9383.5 && z !== -9369) continue;
    for (const side of [-1, 1]) {
      const nx = 0.8 * side, nz = 0.6 * side;
      const pt = (u: number, y: number, inset: number) => [x + nx * inset + u * nz, y, z + nz * inset - u * nx];
      const strip = (u: number, v: number, w: number, h: number, colour: number, depth: number) =>
        panel(colour, depth > 0.1, pt(u,v,depth), pt(u+w,v,depth), pt(u+w,v+h,depth), pt(u,v+h,depth));
      strip(-0.61, 2.65, 1.22, 1.65, 0x103943, 0.098);
      strip(-0.61, 4.19, 1.22, 0.11, 0xffbf55, 0.116);
      strip(-0.61, 2.66, 1.22, 0.13, 0x44d8cf, 0.116);
      strip(-0.31, 2.98, 0.17, 1.02, 0xfff2d4, 0.116);
      strip(-0.14, 3.84, 0.48, 0.16, 0xfff2d4, 0.116);
      strip(-0.14, 3.39, 0.48, 0.16, 0xfff2d4, 0.116);
      strip(0.17, 3.55, 0.17, 0.29, 0xfff2d4, 0.116);
    }
  }
}
