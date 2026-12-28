// THE BLUE FLASH (2026-12-28): a see-through sheet over half the cabin for one frame, seen from the seat in Anaheim at night. It was the road: a
// street tile's triangle, metres long, with one corner in the very plane of the eye (within half a millimetre, beside or under the car). Its depth
// is worked out by dividing by the corner's distance ahead of the eye, next to nothing there, so the whole triangle came out nearer than the
// dashboard and was drawn over it. The corner is moved to 2 mm off that plane. Nothing that near is ever in the picture (the cameras see from
// 50 mm on), so nothing else changes. In three's own chunk, so it holds for every material and every surface, not only the street's.
// (Perspective cameras only: a flat picture drawn at 0 by a camera without perspective must stay at 0.)
import * as THREE from 'three';

const LINE = 'gl_Position = projectionMatrix * mvPosition;', C = THREE.ShaderChunk;
export const EYE_PLANE = 0.002;
if (!C.project_vertex.includes('EYE PLANE')) C.project_vertex = C.project_vertex.replace(LINE, `// EYE PLANE
if ( projectionMatrix[ 2 ][ 3 ] != 0.0 && abs( mvPosition.z ) < ${EYE_PLANE} ) mvPosition.z = mvPosition.z < 0.0 ? - ${EYE_PLANE} : ${EYE_PLANE};
${LINE}`);
