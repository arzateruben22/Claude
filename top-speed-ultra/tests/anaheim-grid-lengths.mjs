// CPU-only. Run from the game root. Length is per mapped carriageway, not lane-km.
// Use the city clip independently from the union of road geometry in local slices.
// The drive layer is a derived product and would double-count the source roads.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const names=['La Palma Avenue','Lincoln Avenue','Ball Road','Katella Avenue','Orangewood Avenue',
  'Euclid Street','Brookhurst Street','Harbor Boulevard','Anaheim Boulevard','State College Boulevard'];
const normalize = name => (name||'').replace(/^(North|East|South|West) /,'');
const lengths = names.map(name=>({name,city:0,union:0,drivable:0}));
const rowFor = name => lengths.find(r=>r.name===normalize(name));
const seen = new Set();
for (const file of ['streets-city','slice','resort-slice','downtown-slice','sportsbar-slice']) {
  const data=JSON.parse(await readFile('src/data/anaheim/'+file+'.json','utf8'));
  for (const road of data.seg) {
    const row=rowFor(data.dict.name[road.n]);
    const kind=(data.dict.cls||data.dict.seg)[road.c];
    if (!row || !['primary','secondary','tertiary','trunk','residential','living_street','unclassified'].includes(kind) || road.uc) continue;
    let x=road.p[0],z=road.p[1];
    for(let i=2;i<road.p.length;i+=2){
      const a=x+','+z, dx=road.p[i], dz=road.p[i+1];
      x+=dx; z+=dz;
      const b=x+','+z, key=row.name+'|'+[a,b].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const m=Math.hypot(dx,dz)/10;
      if(file==='streets-city') row.city+=m;
      row.union+=m;
    }
  }
}
const result=await build({
  stdin:{contents:"export {StreetGraph} from './src/game/anaheim/StreetGraph'",resolveDir:process.cwd()},
  bundle:true,platform:'node',write:false,format:'esm',define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));}}],
});
const {StreetGraph}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph();
for(const link of graph.links){
  const row=rowFor(link.label);
  if(row)row.drivable+=link.path().len;
}
console.log('Metres | city extract | all extracts (unique edges) | StreetGraph');
for(const row of lengths){
  assert(row.city>0 && row.union>=row.city && Number.isFinite(row.drivable));
  console.log([row.name,...[row.city,row.union,row.drivable].map(Math.round)].join(' | '));
}
