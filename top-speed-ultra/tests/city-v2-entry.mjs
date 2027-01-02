// Node 24. Run from an assembled game. No renderer or world build.
// node tests/city-v2-entry.mjs [--src=.]
// Exercise the production District window, entry and graphics-switch branches.
// Replace only the generated tile with a small mesh reporting its input tier.
// Audit the expensive tile contents separately in city-v2-pack and -stream-cost.
import assert from 'node:assert/strict';
import {build,transform} from 'esbuild';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';

const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d;
const dir=resolve(arg('src','.'),'src/game'),overlay=arg('overlay','');
const source=file=>readFileSync(overlay&&existsSync(resolve(overlay,'src/game',file))?
  resolve(overlay,'src/game',file):resolve(dir,file),'utf8');
const game=source('Game.ts');
const section=(a,b,from)=>{
 const i=game.indexOf(a,game.indexOf(from)),j=game.indexOf(b,i);
 assert(i>0&&j>i,'missing '+a);
 return game.slice(i,j);
};
const cityStream=section('const ultra=', 'if (this.approach) {', 'private stream(budget: number)');
const rebuild=section('const p = this.phys;', 'if (reclip) this.previewRoads', 'this.configureCar(this.mode, true);  // the car');
const {code}=await transform(`class Driver {
 stream(budget:number){${cityStream} }}
 switch(){const crossing=this.approach??this.departure;${rebuild}}
}`,{loader:'ts',target:'es2022'});
const x=-7879.2,z=-8413.75,ORIGIN={x,z};
const Driver=new Function('ORIGIN','streamDistrict',code+';return Driver')(ORIGIN,
 (city,x,z,n)=>city.stream(x,z,n));

const {outputFiles}=await build({
 stdin:{resolveDir:resolve(dir,'anaheim'),contents:`
  export {District} from './District'; export {Mesh,BufferGeometry} from 'three';
  export {StreetGraph,key} from './StreetGraph';
  export {harborTiles} from './HarborCorners';
  export {harborBuilding,approachHarbor} from './city-v2/HarborLoader';`},
 platform:'node',bundle:true,format:'cjs',write:false,define:{'import.meta.env':'{}'},
 plugins:[{name:'observe',setup(b){
  b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?
     {contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
  b.onLoad({filter:/[/\\]anaheim[/\\]District\.ts$/,namespace:'file'},({path})=>({
     resolveDir:dirname(path),contents:source('anaheim/District.ts'),loader:'ts'}));
  b.onResolve({filter:/^\.\/StreetMesh$/,namespace:'file'},({importer})=>importer.endsWith('/District.ts')?
      {path:importer,namespace:'probe'}:undefined);
  b.onLoad({filter:/.*/,namespace:'probe'},({path})=>({
    resolveDir:dirname(path),contents:"export * from './StreetMesh'; export function tile(...args){return observe(...args)}"
  }));
 }}]
});
const errors=[],init=new Function('module','observe',outputFiles[0].text);
const check=(ok,reason)=>{if(!ok)errors.push(reason)};
for(const open of [false,true]){
 globalThis.__allStreets=open;
 const m={};init(m,observe);
 const lib=m.exports,ids=[...lib.harborTiles];
 assert.equal(ids.length,6);
 let created=0,disposed=0;
 function observe(graph,cx,cz,mat,signals,bowl,banners,detail){
  const id=lib.key(cx+1,cz+1),g=new lib.BufferGeometry(),mesh=new lib.Mesh(g,mat);
  created++;
  g.addEventListener('dispose',()=>disposed++);
  g.userData.farCount=0;mesh.userData={neon:[],glints:[]};
  if(lib.harborBuilding&&ids.includes(id))mesh.userData.harborDetail=detail;
  return mesh;
 }
 function driver(){
  const d=new Driver();
  d.phys={x,z,psi:0};d.settings={quality:'ultra'};
  d.city=new lib.District(undefined,undefined,undefined,lib.StreetGraph.bare());
  return d;
 }
 const count=(d,tier)=>ids.filter(k=>d.city.tiles.has(k)&&d.city.tiles.get(k).userData.harborDetail===tier).length;
 const delayed=driver();
 delayed.stream(25);
 assert.equal(delayed.city.tiles.size,25);
 assert.equal(count(delayed,undefined),6);
 await lib.approachHarbor(x,z);
 assert.equal(!!lib.harborBuilding,open);
 const recovered=[];
 for(let i=0;i<6;i++){
  const old=created;
  delayed.stream(1);
  recovered.push(count(delayed,true));
  check(delayed.city.ready&&delayed.city.junctions.size===25&&created-old<=1,'late load displaced another cell');
 }
 check(recovered.at(-1)===(open?6:0),'late chunk never replaced ordinary cells');
 delayed.city.dispose();
 if(!open){
  assert.equal(created,25);assert.equal(disposed,created);
  console.log('closed map, no chunk or geometry replacement');
  continue;
 }
 console.log('late load, Ultra cells on each call',recovered);
 const d=driver();d.stream(25);
 console.log('direct entry, Ultra cells',count(d,true));
 check(count(d,true)===6,'wrong detail before first draw');
 // On old builds the warm draw sets detail. Drain it to separate the
 // next independent case from the direct-start error.
 d.city.detail.value=true;d.stream(25);
 assert.equal(count(d,true),6);
 for(const [quality,tier] of [['low',false],['ultra',true]]){
  d.settings.quality=quality;
  d.switch();
  console.log('held switch to',quality,'matching cells before first draw',count(d,tier));
  check(count(d,tier)===6,'held switch to '+quality+' left previous tier');
  d.city.detail.value=tier;d.stream(25);
  assert.equal(count(d,tier),6);
 }
 const sizes=[];
 d.city.detail.value=false;
 for(let i=0;i<6;i++){
  const old=created;
  d.city.stream(x,z,1);sizes.push(d.city.tiles.size);
  assert(created-old<=1);
  check(d.city.tiles.size===d.city.junctions.size,'mismatched signal records');
 }
 console.log('one-cell replacement, live window',sizes);
 check(sizes.every(n=>n===25),'missing live tiles after tier change');
 assert.equal(count(d,false),6);
 d.city.dispose();
 assert.equal(disposed,created);
}
assert.deepEqual(errors,[]);
console.log('No gaps or stale detail. All small geometries were disposed.');
