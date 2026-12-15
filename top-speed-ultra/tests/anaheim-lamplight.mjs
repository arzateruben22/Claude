// Check the real road bake at fixed distances, with no browser or test textures.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle = await build({stdin:{contents:"export {Batch} from './src/game/anaheim/StreetMesh';",resolveDir:process.cwd()},
  bundle:true,write:false,format:'esm',platform:'node',define:{'import.meta.env':'{}'}});
const {Batch} = await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
function sample(x,y,lamps) {
  const batch=new Batch();
  batch.lamps.push(...lamps);
  batch.quad(0x494c51,x,y,0,x+1,y,0,x+1,y,1,x,y,1);
  const {geometry:g}=batch.mesh();
  assert.equal(g.attributes.streetLamp.array.byteLength,4);
  assert.equal(g.index.count,6);
  const result=g.attributes.streetLamp.array[0];
  g.dispose();
  return result;
}
const bulbs=[{x:0,z:0}], radii=[0,4,8,12,16,20,24];
const stops=radii.map(r=>sample(r,0,bulbs));
console.log({radii,stops});
assert.equal(sample(0,0,[]),0);
assert.equal(sample(0,4,bulbs),0);
assert.equal(sample(0,0,bulbs.concat(bulbs)),stops[0]);
assert.equal(stops.at(-1),0);
assert(stops[0]>=90 && stops[0]<180,'distinct from the brighter actual lamp');
assert(stops[2]>=50 && stops[4]>=8,'pavement lit to the next lane');
assert(stops.every((v,i)=>!i || stops[i-1]>=v),'no bright ring');
assert(sample(4,-.05,bulbs)>stops[1],'walk reflects more than asphalt');
console.log('PASS lamp falloff, pavement, sidewalk and overlap');
