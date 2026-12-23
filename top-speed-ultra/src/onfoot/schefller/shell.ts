// The Schefller's outside on the walking page (phase 1; owner-refs/briefs/schefller-exterior-2026-12-21.md): the
// shared plan's faces (./plan.ts) into the page's own batches. lot57/data.ts calls this from buildStreets and asks
// `claimed` before it draws a mapped building, so the real block, the ballpark and what stands on its plaza come
// from the plan instead of the map's plain boxes. Doors shut, nothing inside yet.
//
// Draw calls: the shell is three batches on every preset (walls, panes and frames, tubes); HD and Ultra add three
// more (the `hq-` prefix, lot57 main.ts applyQuality). The big R and the ballpark are in batches of their own, so
// a view that looks away from them doesn't draw them.
import * as THREE from 'three';
import type { Batch, Kit } from '../lot57/geom';
import { GLOW, type Mats } from '../lot57/mats';
import { box, poly, type Collider } from '../lot57/collide';
import { ballpark, onBallpark, onBlock, rSign, rSignPlinths, schefllerRing, shell, WALK_BAYS, type Kind, type Layer, type Sink } from './plan';

/** tubes: pale and bright by day, brighter after dark (the street-light channel is the night's level; mats.ts setNight) */
function tubeMaterial(pull: number) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -pull, polygonOffsetUnits: -4 * pull });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlowB = GLOW.b;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uGlowB;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.85 + 3.4 * uGlowB.r;');
  };
  m.customProgramCacheKey = () => 'schefller-tube';
  return m;
}
/** the building glass, pulled a little towards the eye: panes and frames lie a few centimetres proud of the walls,
 *  which the depth buffer can't tell apart from across the street */
function paneMaterial(mats: Mats, pull: number) {
  const m = mats.bldGlass.clone();
  m.onBeforeCompile = mats.bldGlass.onBeforeCompile; m.customProgramCacheKey = mats.bldGlass.customProgramCacheKey;
  m.polygonOffset = true; m.polygonOffsetFactor = -pull; m.polygonOffsetUnits = -4 * pull;
  return m;
}
/** the backdrop's paint, seen from both sides: its masts, palm fronds and pennants are single crossed faces */
function bothSides(mats: Mats) {
  const m = mats.paint.clone();
  m.onBeforeCompile = mats.paint.onBeforeCompile; m.customProgramCacheKey = mats.paint.customProgramCacheKey;
  // Keep the sky reflection off the lacquer's dark bevels at noon.
  m.envMapIntensity = 0.57;
  m.side = THREE.DoubleSide;
  return m;
}
const dim = (hex: number, k: number) => (Math.round(((hex >> 16) & 255) * k) << 16) | (Math.round(((hex >> 8) & 255) * k) << 8) | Math.round((hex & 255) * k);

/** the plan's faces into three batches. Night light: a lit pane is dark bronze glass by day and carries its own
 *  light after dark; a sign face and floodlit stone carry a share of their own colour (Batch.emit, the street channel) */
function sink(walls: Batch, panes: Batch, tubes: Batch): Sink {
  const put = (kind: Kind, hex: number, v: number[], quad: boolean) => {
    const b = kind === 'glass' || kind === 'lit' || kind === 'trim' || kind === 'shop' ? panes : kind === 'neon' ? tubes : walls;
    // (the night's own light, plan.ts: a balcony's recess, a line of light, the washed piers, shop glass; paint and glass by day)
    b.emit = kind === 'lit' ? [0, 52, 0] : kind === 'glow' || kind === 'board' ? [0, 1.5, 0] : kind === 'wash' ? [0, 0.5, 0]
      : kind === 'warm' ? [0, 1.3, 0] : kind === 'line' || kind === 'mark' ? [0, 9, 0] : kind === 'flood' ? [0, 0.9, 0] : kind === 'shop' ? [0, 3, 0] : null;
    // (a room with its lamp off at noon is dark glass like its neighbours, not a tan pane: half the paint, twice the light)
    const c = kind === 'lit' ? dim(hex, 0.17) : hex, p = (i: number) => [v[i], v[i + 1], v[i + 2]];
    if (quad) b.quad(p(0), p(3), p(6), p(9), c); else b.tri(p(0), p(3), p(6), c);
    b.emit = null;
  };
  return { quad: (kind, hex, v) => put(kind, hex, v, true), tri: (kind, hex, v) => put(kind, hex, v, false) };
}

/** draw the building, the big R and the ballpark, and add their colliders (the block; the sign's two plinths) */
export function buildSchefller(kit: Kit, mats: Mats, colliders: Collider[]) {
  const layers: [string, Layer][] = [['', 0], ['hq-', 1], ['ultra-', 2]];
  const paint2 = bothSides(mats);
  for (const [pre, layer] of layers) {
    const tubes = tubeMaterial(2 + 2 * layer), glass = paneMaterial(mats, 2 + 2 * layer);
    const o = { glow: false }, flat = { glow: false, ao: false };
    shell(sink(kit.get(`${pre}schefller-walls`, mats.paint, o), kit.get(`${pre}schefller-panes`, glass, flat), kit.get(`${pre}schefller-tubes`, tubes, flat)), layer);
    const far = sink(kit.get(`${pre}backdrop-walls`, paint2, flat), kit.get(`${pre}backdrop-panes`, glass, flat), kit.get(`${pre}backdrop-tubes`, tubes, flat));
    rSign(far, layer); ballpark(far, layer, WALK_BAYS[0], WALK_BAYS[1]);
  }
  colliders.push(poly(schefllerRing(), 'building', true));
  for (const p of rSignPlinths()) colliders.push(box(p.x, p.z, p.w, p.d, p.rot, 'building', true));
}

/**
 * lot57/data.ts asks this for every mapped building before it draws it. For one of ours (the block; the bowl and
 * the small structures on its plaza) it returns an undo: data.ts still runs its own code, so every other building
 * keeps the tone its seeded draw gave it, then calls the undo and the plain box is gone again.
 */
export function claimed(cx: number, cz: number, batches: Batch[], colliders: Collider[]): (() => void) | null {
  if (!onBlock(cx, cz) && !onBallpark(cx, cz)) return null;
  const marks = batches.map((b) => b.vertices), solid = colliders.length;
  return () => {
    batches.forEach((b, i) => {
      const n = marks[i], self = (b as unknown as { self: number[] }).self;
      b.pos.length = n * 3; b.nor.length = n * 3; b.col.length = n * 3; b.uv.length = n * 2;
      if (self.length > n * 3) self.length = n * 3;
    });
    colliders.length = solid;
  };
}
/** the ballpark's light towers are the plan's four, not the mapped points */
export const ballparkTower = (x: number, z: number) => onBallpark(x, z);
