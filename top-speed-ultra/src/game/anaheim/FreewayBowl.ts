// Through traffic never builds the street district. Carry its silhouette in the
// normal terrain tile on the freeway side of the ramp clipping plane. Both LODs
// have the same outline, and RampView clips this batch with the rest of the tile.
import * as THREE from 'three';
import { BALLPARK, R_SIGN, ballpark, rSign, type Kind, type Sink } from '../../onfoot/schefller/plan';
import { ORIGIN } from '../../onfoot/lot57/coords';

export const stadiumX = ORIGIN.x + BALLPARK.x, stadiumZ = ORIGIN.z + BALLPARK.z;

export function onPlaza(x: number, z: number, margin: number) {
  return ((x - stadiumX) / (BALLPARK.rx + 25 + margin)) ** 2 +
    ((z - stadiumZ) / (BALLPARK.rz + 25 + margin)) ** 2 < 1 ||
    (Math.abs(x - ORIGIN.x - R_SIGN.x) < 30 + margin && Math.abs(z - ORIGIN.z - R_SIGN.z) < 5 + margin);
}

export function bowlMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.userData.passing = true;       // (it goes with its tile: render/Programs.ts keeps its program)
  const night = { value: 0 };
  mat.onBeforeCompile = shader => {
    shader.uniforms.uBowlNight = night;
    shader.vertexShader = 'attribute float lamp; varying float vLamp;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_FOG\nvFogDepth *= 0.4;\n#endif');
    shader.fragmentShader = 'varying float vLamp; uniform float uBowlNight;\n' + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLamp * uBowlNight * 2.2;');
  };
  return { mat, night };
}

/** One indexed batch with no maps or shadow pass. The same colours as the
 * district, with just the lamp and sign contribution baked at each vertex. */
export function freewayBowl(x0: number, z0: number, y: number, daylight: () => number) {
  const pos: number[] = [], col: number[] = [], light: number[] = [], indices: number[] = [];
  const c = new THREE.Color();
  const put = (kind: Kind, hex: number, v: number[]) => {
    const start = pos.length / 3;
    // (fix 4, 2026-12-22: the stone under its floodlights carries more, so the arcade stands in the dark)
    const lit = kind === 'neon' || kind === 'lit' ? 255 : kind === 'glow' ? 206 : kind === 'wash' ? 150 : 0;
    c.setHex(hex);
    for (let i = 0; i < v.length; i += 3) {
      pos.push(ORIGIN.x + v[i] - x0, v[i+1] + y, ORIGIN.z + v[i+2] - z0);
      col.push(Math.round(c.r*255), Math.round(c.g*255), Math.round(c.b*255));
      light.push(lit);
    }
    indices.push(start, start+1, start+2);
    if (v.length === 12) indices.push(start, start+2, start+3);
  };
  const sink: Sink = { quad: put, tri: put };
  ballpark(sink, 0); rSign(sink, 0);
  // (fix 4) and the concourse's lit row all the way round: the close-up layer's, its lit bands only
  ballpark({ quad: (k, h, v) => { if (k === 'lit') put(k, h, v); }, tri: () => {} }, 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Uint8BufferAttribute(col, 3, true));
  geo.setAttribute('lamp', new THREE.Uint8BufferAttribute(light, 1, true));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const { mat, night } = bowlMaterial();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Orangewood bowl';
  mesh.userData.own = mesh.userData.ownBowlMaterial = true;
  mesh.onBeforeRender = () => { night.value = 1 - daylight(); };
  return mesh;
}
