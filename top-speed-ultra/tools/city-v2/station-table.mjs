// From top-speed-ultra: node tools/city-v2/station-table.mjs aligned docs/city-v2/before.csv
// Keep the original measurements, including the slower software frames.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {expected,evidence} from './proof.mjs';
import assert from 'node:assert/strict';
const [, ,source,output]=process.argv;
const dir=resolve(evidence,source);
const history=join(dir,'provenance.txt');
const provenance=existsSync(history)?JSON.parse(readFileSync(history,'utf8')):{raw:source,corrected:[]};
const lines=['view,recording,subject,camera,link,lane,x_m,z_m,heading_rad,yaw_rad,style,quality,light,weather,canvas_width,canvas_height,dpr,calls,triangles,textures,programs,tiles,geometries,heap_bytes,model_bytes,model_peak_bytes,page_textures,host_ms,frame_1_ms,frame_2_ms'];
let hash;
for(const name of expected){
 const r=JSON.parse(readFileSync(join(dir,name+'.json'),'utf8'));
 hash??=r.hash;
 assert.equal(r.hash,hash);
 assert.equal(r.name,name);
 assert(!r.gpu.lost && !r.error && !r.errors?.length);
 const take=provenance.corrected.includes(name)?provenance.repeat:provenance.raw;
 const row=[r.name,take,r.subject,r.cam,r.id,r.lane,r.x,r.z,r.heading,r.lookYaw,r.style,r.quality,r.lighting,r.weather,...r.canvas,
   r.dpr,r.calls,r.tris,r.textures,r.programs,r.tiles,r.geometries,r.heapBytes,r.gpu.bytes,r.gpu.peakBytes,r.gpu.nTex,r.frameMs,...r.ms];
 assert.equal(row.length,lines[0].split(',').length);
 assert(row.every(x=>typeof x==='string'||Number.isFinite(x)));
 lines.push(row.map(x=>typeof x==='string'?'"'+x.replaceAll('"','""')+'"':x).join(','));
}
writeFileSync(output,lines.join('\n')+'\n');
console.log(lines.length-1,hash);
