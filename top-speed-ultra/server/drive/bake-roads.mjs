// Offline build step only. Feed the same baked decks, ramp cuts, shoulders,
// district and temporary turns as the game to the private test server.
// From the game root: node server/drive/bake-roads.mjs > tests/out/roads.json
// Nothing from this builder or the generated file belongs in a client build.
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

export async function bakeRoads() {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const bundle = await build({
    stdin:{resolveDir:root, contents:`
      export {Network} from './src/game/world/Network';
      export {freewayReturn} from './src/game/world/FreewayReturn';
      export {StreetGraph,EAST,SOUTH} from './src/game/anaheim/StreetGraph';
      export {COURTS} from './src/game/anaheim/LotSurface';
      export {STEP} from './src/game/world/Path';`},
    platform:'node', bundle:true, write:false, format:'esm', define:{'import.meta.env':'{}'},
    plugins:[{ name:'streets', setup(b) {
      b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
    }}],
  });
  const {Network,StreetGraph,freewayReturn,STEP,EAST,SOUTH,COURTS} = await import('data:text/javascript;base64,' +
    Buffer.from(bundle.outputFiles[0].text).toString('base64'));
  const net = await Network.load(), graph = new StreetGraph(undefined,undefined,net);
  const strips = [];
  // Widths in metres, coordinates rounded to centimetres. Sample freeways
  // every 8 m and keep the game's finer 2 m spacing on ramps and turns.
  const stride = 4;
  function add(p,left,right,jump=1,departure) {
    const strip = [left,right];
    const point = (s,x,y,z) => {
      if (departure) {
        // Game.updateDeparture eases from the canonical district datum
        // into the freeway's deck. Do not accept an arbitrary client lift.
        const u = Math.min(1,s/departure.station);
        y += departure.rise*u*u*(3-2*u);
      }
      strip.push(Math.round(x*100),Math.round(y*100),Math.round(z*100));
    };
    for (let i=0; i*STEP<p.end; i+=jump) point(i*STEP,p.xs[i],p.ys[i],p.zs[i]);
    const q = p.sample(p.end);
    const j = p.n-1;
    if (p.end === p.len) point(p.end,p.xs[j],p.ys[j],p.zs[j]);
    else point(p.end,q.x,q.y,q.z);
    strips.push(strip);
  }
  for (const p of net.paths) add(p,-p.paveL,p.paveR,p.main ? stride : 1);
  const streets = strips.length;
  for (const road of graph.links) add(road.path(),road.width,road.width,1,road.departure);
  const turns = strips.length;
  for (const p of graph.returns.values()) add(p,-p.edgeL,p.edgeR);
  for (const road of net.paths) {
    const p = freewayReturn(net,road);
    if (p) add(p,-p.edgeL,p.edgeR);
  }
  // The two venue pads extend beyond the last mapped driving lane. Reuse
  // their convex kerbs and the actual obstacle footprints from the game.
  const lots=COURTS.map(({edges,boxes,walls})=>({
    border:edges.map(({nx,nz,c})=>[nx,nz,c]),
    obstacles:boxes.map(({first,n})=>walls.slice(first,first+n).map(({nx,nz,ax,az})=>[-nx,-nz,-nx*ax-nz*az])),
  }));
  return {version:1,attribution:[net.attribution,graph.data.attribution],mainStep:stride*STEP,streets,turns,strips,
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
