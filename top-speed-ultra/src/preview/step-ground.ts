// The ground where you step out of a car (2026-12-23): at the swap the two scenes' asphalt is one plain tone, and plain
// grey reads as a blank screen. Both scenes hang these same worn stones and pits beside the car, in as you look down
// (CarDoor.lighten) and out as the walking page's own grain eases in. For every body: car-doors.ts's own doors and the
// OC Vespera's (ultra/vespera.ts).
import * as THREE from 'three';

function grit(seed: number, n: number, big: number, y: number) {
  let r = seed; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  const pos: number[] = [], ix: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = -1.02 - 5.4 * rnd() ** 1.35, z = -4.6 + 7.6 * rnd(), s = big * (0.5 + rnd()) * (1 + 0.1 * Math.hypot(x + 1.36, z - 0.62)), a0 = rnd() * 6.283, k = pos.length / 3;
    for (let j = 0; j < 5; j++) { const a = a0 - (j / 5) * 6.283, q = s * (0.65 + 0.6 * rnd()); pos.push(x + Math.cos(a) * q, y, z + Math.sin(a) * q * 0.75); }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 3, k + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
  return g;
}

/** the stones in the car's frame, hidden until show(k): 0 none .. 1 the step's */
export function stepGround() {
  const group = new THREE.Group(); group.name = 'door-ground'; group.visible = false;
  const mats = [[0xffffff, 0.12], [0x000000, 0.3]].map(([color, k]) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: k, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -24 }); m.userData.k = k; return m; });
  [grit(4177, 2600, 0.0105, 0.041), grit(911, 900, 0.013, 0.04)].forEach((g, i) => { const m = new THREE.Mesh(g, mats[i]); m.name = i ? 'pits' : 'stones'; m.userData.noAO = true; group.add(m); });
  return {
    group,
    show(k: number) { group.visible = k > 0.01; for (const m of mats) m.opacity = m.userData.k * k; },
    dispose() { for (const m of group.children) (m as THREE.Mesh).geometry.dispose(); for (const m of mats) m.dispose(); },
  };
}
