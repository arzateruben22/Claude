// node tests/venue-sky.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as THREE from 'three';

const { outputFiles } = await build({entryPoints:['src/onfoot/lot57/sky.ts'],format:'esm',bundle:true,write:false});
const { SkyDress } = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const positions = [], peaks = [76,140,75,216,76];
for (const radius of [4200,3300]) {
  for (const [i,peak] of peaks.entries()) {
    const a = i * Math.PI / 2, x = radius * Math.cos(a), z = radius * Math.sin(a);
    positions.push(x,-60,z,x,radius===4200 ? peak : 25,z);
  }
}
const mat = new THREE.MeshBasicMaterial({vertexColors:true});
const mountains = new THREE.Mesh(new THREE.BufferGeometry(),mat);
mountains.geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
new SkyDress({ mountains, sky:new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial()),
  clouds:new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial()) });
assert.equal(mat.vertexColors,false);
const g=mountains.geometry, heights = [];
for (let i=0; i<g.attributes.position.count; i++) {
  const pos=g.attributes.position;
  assert.ok(Number.isFinite(pos.getY(i)));
  if (Math.abs(Math.hypot(pos.getX(i),pos.getZ(i))-4200)<.1) heights.push(pos.getY(i));
}
assert.deepEqual(heights,peaks);
console.log('PASS one complete far crest, finite slopes and no missing colour attribute');
