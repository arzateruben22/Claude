import * as THREE from 'three';

/**
 * The 3.2 km ground under a walking page. As one quad its two triangles are so long that, at some views, their depth
 * came out nearer than the asphalt lying 5 cm over them, and a whole patch of the lot flashed dry-grass olive for as
 * long as you looked that way (found 2026-12-22: 11 of 150 views at Diamond Boulevard, 2 of 150 at Vega & Vinnie's, and
 * mid-step on Get out). Here it is a grid with its lines close together where you walk (25 m at the middle, 375 m at
 * the edge), so no triangle near you is long; the texture lies where it did.
 */
export function groundPlane(size = 3200, cells = 16) {
  const g = new THREE.PlaneGeometry(size, size, cells, cells), p = g.attributes.position, uv = g.attributes.uv, half = size / 2;
  const near = (v: number) => { const t = v / half; return Math.sign(t) * t * t * half; };
  for (let i = 0; i < p.count; i++) {
    const x = near(p.getX(i)), y = near(p.getY(i));
    p.setXY(i, x, y); uv.setXY(i, x / size + 0.5, y / size + 0.5);
  }
  g.computeBoundingSphere();
  return g;
}
