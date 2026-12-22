// Offline build step only. Feed the same baked decks, ramp cuts, shoulders,
// district and temporary turns as the game to the private test server.
// From the game root: node server/drive/bake-roads.mjs > tests/out/roads.json
// Nothing from this builder or the generated file belongs in a client build.
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

// Tests may point this at a second game checkout (e.g. an expanded Anaheim
// grid). Only the offline tool resolves game modules. Never accept map data
// or module paths from a socket.
export async function mappedGame(root=fileURLToPath(new URL('../../', import.meta.url))) {
  const adapter=fileURLToPath(new URL('../../src/net/online/elevation.ts', import.meta.url));
  const bundle = await build({
    stdin:{resolveDir:root, contents:`
      export {District,ANAHEIM_EXITS} from './src/game/anaheim/District';
      export {arrivalHeight,departureWeight,datum,roadPose,localHeight} from ${JSON.stringify(adapter)};
      export {Network} from './src/game/world/Network';
      export {freewayReturn} from './src/game/world/FreewayReturn';
      export {StreetGraph,EAST,SOUTH} from './src/game/anaheim/StreetGraph';
      export {COURTS} from './src/game/anaheim/LotSurface';
      export {STEP} from './src/game/world/Path';`},
    platform:'node', bundle:true, write:false, format:'esm', define:{'import.meta.env':'{}'},
    plugins:[{name:'exits',setup(b) {
      b.onResolve({filter:/drive-exits\.json$/},()=>({path:resolve(root,'src/data/anaheim/drive-exits.json')}));
    }}, { name:'streets', setup(b) {
      b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
    }}],
  });
  return import('data:text/javascript;base64,' +
    Buffer.from(bundle.outputFiles[0].text).toString('base64'));
}
export async function bakeRoads(game=mappedGame()) {
  const {Network,StreetGraph,freewayReturn,STEP,EAST,SOUTH,COURTS,ANAHEIM_EXITS,
    arrivalHeight,departureWeight,datum} = await game;
  const net=await Network.load(), graph=new StreetGraph(undefined,undefined,net);
  if (graph.base!==datum) throw Error('The shared Anaheim elevation no longer matches StreetGraph');
  const strips = [], widths = {}, rejoins = [];
  // Widths in metres, coordinates rounded to centimetres. Sample freeways
  // every 8 m and keep the game's finer 2 m spacing on ramps and turns.
  const stride = 4;
  function add(p,left,right,jump=1,link) {
    const strip = [left,right], profile=[];
    const point = (s,x,y,z) => {
      const d=link?.departure;
      if (d) y+=d.rise*departureWeight(d,x,z,s);
      if (link) {
        const w=link.halfWidth(s);
        profile.push(w);
        strip[0]=strip[1]=Math.max(strip[0],w);
      }
      strip.push(Math.round(x*100),Math.round(y*100),Math.round(z*100));
    };
    for (let i=0; i*STEP<p.end; i+=jump) point(i*STEP,p.xs[i],p.ys[i],p.zs[i]);
    const q = p.sample(p.end);
    const j = p.n-1;
    if (p.end === p.len) point(p.end,p.xs[j],p.ys[j],p.zs[j]);
    else point(p.end,q.x,q.y,q.z);
    if (profile.some(w=>w!==left)) widths[strips.length]=profile;
    strips.push(strip);
  }
  for (const p of net.paths) add(p,-p.paveL,p.paveR,p.main ? stride : 1);
  const streets = strips.length;
  for (const road of graph.links) add(road.path(),road.width,road.width,1,road);
  const turns = strips.length;
  for (const p of graph.returns.values()) add(p,-p.edgeL,p.edgeR);
  const ramps=net.paths.filter(p=>!p.main && !p.prev && !p.inc.length && net.leadsTo(p));
  for (const road of net.paths) {
    const p = freewayReturn(net,road);
    if (p) add(p,-p.edgeL,p.edgeR);
    const exit=ANAHEIM_EXITS[road.id];
    if (exit) {
      // The last stretch of each off-ramp gradually enters the shared
      // district datum. Include the actual handoff and the surveyed road
      // right up to the junction. Keep the raw freeway deck as well.
      const seam=Math.min(road.end,exit[2])-30;
      const approach=[-road.paveL,road.paveR];
      const sample=s=>{
        const q=road.sample(s);
        approach.push(Math.round(q.x*100),Math.round(arrivalHeight(road,s,q.y,exit)*100),Math.round(q.z*100));
      };
      for(let s=Math.max(0,seam-120);s<seam;s+=STEP) sample(s);
      sample(seam);
      const end=Math.min(road.len,road.project(exit[0]/10,exit[1]/10,seam+30).s);
      for(let s=seam+STEP;s<end;s+=STEP) sample(s);
      const x=exit[0]/10,z=exit[1]/10;
      approach.push(exit[0]*10,Math.round((datum+x*EAST+z*SOUTH)*100),exit[1]*10);
      strips.push(approach);
    } else if (!p && !road.next) {
      // Only terminals for which Game.rejoin can run. Enumerate genuine
      // upstream carriageways (the previous mainline breaks near ties),
      // and store the exact landing lanes, never a generic 700 m radius.
      const from=road.at(Math.max(0,road.end-30),0);
      const mains=new Set(), seen=new Set();
      function trace(link) {
        if (seen.has(link)) return;
        seen.add(link);
        if (link.main) mains.add(link);
        else for (const j of link.inc) trace(j.to);
      }
      trace(road);
      const targets=new Map();
      for (const main of [null,...mains]) {
        let to, best=Infinity;
        if (road.main) {
          to=net.mains.find(q=>q.route===road.route && q!==road);
        } else for (const q of ramps) {
          const len=Math.hypot(q.xs[0]-from.x,q.zs[0]-from.z);
          const score=len+(main?.label===net.leadsTo(q)?0:400);
          if (len<=700 && score<best) {best=score; to=q;}
        }
        if (!to && !main) continue;
        const fallback=!to;
        to??=main;
        const guess=road.main ? to.len-(road.end-30) : road.end-30;
        const s=!road.main && !fallback ? 4 :
          Math.max(5,Math.min(to.len-5,to.project(from.x,from.z,guess).s+(road.main?25:0)));
        const at=to.at(s,to.laneCenter(to.main?1:0));
        targets.set(to.id,{x:at.x,y:at.y,z:at.z,v:road.main?25:fallback?15:12,main:to.main});
      }
      if (targets.size) rejoins.push({x:from.x,y:from.y,z:from.z,width:Math.max(-road.paveL,road.paveR),targets:[...targets.values()]});
    }
  }
  // The two venue pads extend beyond the last mapped driving lane. Reuse
  // their convex kerbs and the actual obstacle footprints from the game.
  const lots=COURTS.map(({edges,boxes,walls})=>({
    border:edges.map(({nx,nz,c})=>[nx,nz,c]),
    obstacles:boxes.map(({first,n})=>walls.slice(first,first+n).map(({nx,nz,ax,az})=>[-nx,-nz,-nx*ax-nz*az])),
  }));
  return {version:1,attribution:[net.attribution,graph.data.attribution],mainStep:stride*STEP,streets,turns,strips,widths,rejoins,
    lots,plane:[graph.base,EAST,SOUTH]};
}

// Two-client fixture. CA-91 West has a straight stretch from station
// 37,850 to 38,744.08 m suitable for 20 s at 100 mph, in adjacent lanes.
// Interpolate the surveyed path independently of the client's prediction.
export function testRun(data) {
  const deck = data.strips[5];
  return (seconds,lateralMetres=0) => {
    if (!(seconds>=0 && seconds<=20)) throw new RangeError('Test run ends at 20 s');
    const v = 44.704, u = (37850+v*seconds)/data.mainStep, i = 2+3*Math.floor(u);
    const at = k => (deck[i+k]+(u%1)*(deck[i+k+3]-deck[i+k]))/100;
    const h = Math.atan2(deck[i+3]-deck[i],deck[i+5]-deck[i+2]);
    return {x:at(0)-Math.cos(h)*lateralMetres,y:at(1),z:at(2)+Math.sin(h)*lateralMetres,h,v};
  };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  process.stdout.write(JSON.stringify(await bakeRoads())+'\n');
}
