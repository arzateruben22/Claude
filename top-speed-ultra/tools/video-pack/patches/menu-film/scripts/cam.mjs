// each angle: the eye and its aim in the car's own frame (x to its right, y up, z back), the lens, and where on the picture the car's middle stands
export const W = 1312, H = 800;
export const ANGLES = {
  rear:  { eye: [2.9, .62, 6.6], at: [0, .62, 0], fov: 34, cx: .765, cy: .545, s: 40 },
  side:  { eye: [6.0, .42, -.3], at: [0, .56, -.1], fov: 50, cx: .728, cy: .58, s: 50 },
  front: { eye: [-3.0, .52, -7.0], at: [0, .55, 0], fov: 31, cx: .745, cy: .555, s: 86 },
  crane: { eye: [4.9, 5.4, 8.2], at: [0, .4, 0], fov: 32, cx: .745, cy: .53, s: 40 },
};
export const setup = (p, name, W, H) => p.evaluate(([a, W, H]) => { const g = window.__game, V = g.camera.position.constructor; window.__A = a;
  window.__aim = (mirror = false) => { const c = g.camera, M = g.car.root.matrixWorld; g.car.root.updateMatrixWorld(true); const k = mirror ? -1 : 1; c.position.copy(new V(a.eye[0], a.eye[1] * k, a.eye[2]).applyMatrix4(M)); c.up.set(0, 1, 0); c.fov = a.fov; c.aspect = W / H; c.near = .05; c.updateProjectionMatrix(); c.lookAt(new V(a.at[0], a.at[1] * k, a.at[2]).applyMatrix4(M)); c.updateMatrixWorld(true); const e = c.projectionMatrix.elements; e[8] -= a.cx * 2 - 1; e[9] += (a.cy * 2 - 1) * k; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); };
  window.__at = (d) => { const L = window.__L; g.traffic.cars.length = 0; g.placeCar(L.path, L.s + d, L.lane, 0); g.stream(25); g.time = 100; g.last = L.now; g.car.update(0, 1, g.phys, false, g.time, g.path); };
  if (!g.__w) { g.__w = 1; const was = g.composer.render.bind(g.composer); g.composer.render = (dt) => { if (g.env.rainLines) g.env.rainLines.visible = false; if (window.__bare) for (const o of g.car.root.children) if (o !== g.car.pool) o.visible = false; window.__aim(); was(dt); }; } }, [ANGLES[name], W, H]);
