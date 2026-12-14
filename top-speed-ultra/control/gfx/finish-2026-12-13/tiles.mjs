// Exercise the same baked map and city objects as the browser, without WebGL.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const result = await build({
  stdin: {contents: "export * from './src/game/anaheim/District'; export { Network } from './src/game/world/Network';", resolveDir:process.cwd()},
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({filter:/drive\.json$/}, async ({path}) => ({ contents: await readFile(path,'utf8'), loader:'text' }));
  } }],
});
const { Network, District, ANAHEIM_EXITS } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));

const net=await Network.load(), city=new District(undefined,undefined,net), entries=city.graph.ramps;
console.log('path,geometry_bytes,triangles,tiles');
for(const id of [...Object.keys(ANAHEIM_EXITS).map(Number).filter(n=>n!==339 && n!==1016),...entries.map(t=>t.departure.ramp.id)]){
  const p=net.paths[id], incoming=!!ANAHEIM_EXITS[id], s=incoming ? Math.min(p.end,ANAHEIM_EXITS[id][2])-30 : Math.min(70,p.end-8);
  const a=p.at(s,0);
  const district=new District(incoming?p:undefined,a,net);
  district.stream(a.x,a.z,25);
  let bytes=0, triangles=0;
  for(const mesh of district.group.children){
    const {index,attributes}=mesh.geometry;
    for(const a of Object.values(attributes))bytes+=a.array.byteLength;
    bytes+=index?.array.byteLength??0;
    triangles+=(index?.count ?? attributes.position.count)/3;
  }
  console.log([id,bytes,triangles,district.group.children.length].join(','));
  assert.equal(district.group.children.length,25);
  assert(bytes < 12*1024*1024);
  district.dispose();
}
city.dispose();
