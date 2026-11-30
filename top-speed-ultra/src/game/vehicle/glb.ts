// The glTF loader's seam. Nothing in the game loaded a GLB before the OC Hypercar's modelled cabin (src/preview/
// cabin-glb.ts); this is the least that lets it be bound and proven: a .glb's bytes to a scene, with three's own
// GLTFLoader as a chunk of its own (loaded on first use, so a game that never asks for a GLB never parses the loader;
// scripts/single-file.mjs folds the chunk into the page like the venues').
// It is the place the GLB car's loader goes (PROJECT_OC_HYPERCAR.md, Phases 5 and 6): the meshopt decoder for gltfpack's
// output, the cache, the LODs and the build flag are that work's, added here rather than beside it.
import type * as THREE from 'three';

export async function parseGlb(buf: ArrayBuffer): Promise<THREE.Group> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().parseAsync(buf, '');
  return gltf.scene;
}
