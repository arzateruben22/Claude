// The one source for what a car may do in an online room: how fast each car goes in each of its tunes, whether that tune
// can leave the ground, how hard it pulls away, and which characters can drive. Written from the game's own cars (src/game/cars.ts topSpeed and
// tuneFor, src/onfoot/cast.ts), read by the room server (server/drive/protocol.ts) and by the page (src/net/online/).
//   node server/drive/limits.mjs             rewrite src/net/driveLimits.ts after a car, a tune or the cast changes
//   node server/drive/limits.mjs --check     fail if the file no longer matches the game
//   DRIVE_GAME_ROOT=/path/to/top-speed-ultra node server/drive/limits.mjs --print     another checkout's numbers
// The room server's build (server/rooms/bake.mjs) refuses to go on with a file that is out of date.
import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const home=fileURLToPath(new URL('../../',import.meta.url));
const file=resolve(home,'src/net/driveLimits.ts');

const PULL_MARGIN=1.25;
export async function driveLimits(root=home) {
  const {outputFiles}=await build({stdin:{resolveDir:root,contents:`
    export {CARS,topSpeed,tuneFor,applyCar} from './src/game/cars';
    export {HOP,HyperAbility} from './src/game/vehicle/HyperAbility';
    export {CarPhysics} from './src/game/vehicle/Physics';
    export {pickable} from './src/onfoot/cast';`},
    write:false,bundle:true,format:'esm',platform:'node',define:{'import.meta.env':'{}'}});
  const {CARS,topSpeed,tuneFor,applyCar,CarPhysics,HyperAbility,HOP,pickable}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
  // The steepest freeway falls 10%, a few ramps 20% for sixty metres: the margin is for those. The car goes down the hill
  // from a standing start, full throttle, on its own physics.
  const hill={len:9000,edgeL:-50,edgeR:50,heading:()=>0,project:(x,z,_s,o={})=>Object.assign(o,{s:z,d:-x}),
    at:(s,d,o={})=>Object.assign(o,{x:-d,y:-.1*s,z:s,h:0}),sample:(s,o={})=>Object.assign(o,{x:0,y:-.1*s,z:s,h:0,k:0,slope:-.1})};
  const open={wallsNear:(_x,_z,_y,_r,out)=>{ out.length=0; return out; }}, full={steer:0,throttle:1,brake:0,handbrake:false};
  const pullOf=tune=>{
    applyCar(tune);
    const car=new CarPhysics(), fans=new HyperAbility(), v=[];
    fans.reset(tune.ability==='hyper'); car.placeAt(hill,1,0,0);
    for (let i=0;i<120*20;i++) { fans.step(1/120,car,full,true); car.step(1/120,full,hill,open); v.push(car.speed); }
    return Math.ceil(PULL_MARGIN*Math.max(...v.slice(12).map((x,i)=>(x-v[i])*10))*100)/100;
  };
  const cars={};
  for (const car of CARS) {
    const top={}, lift={}, pull={};
    for (const [name,mode] of [['race','survival'],['unleashed','free']]) {
      const tune=tuneFor(car,mode);
      top[name]=topSpeed(tune);
      lift[name]=tune.ability==='hyper'?HOP.maxPeak:0;
      pull[name]=pullOf(tune);
    }
    cars[car.id]={top,lift,pull};
  }
  return {cars,cast:pickable(true).map(c=>c.id)};
}

export function limitsSource({cars,cast}) {
  const row=([id,{top,lift,pull}])=>`  '${id}': {top:{race:${top.race},unleashed:${top.unleashed}},lift:{race:${lift.race},unleashed:${lift.unleashed}},pull:{race:${pull.race},unleashed:${pull.unleashed}}},`;
  return `// Made by node server/drive/limits.mjs from the game's own cars and cast. Do not edit: run it again.
// Top speeds on the flat in m/s, the highest a car's wheels may leave the road in m, and the hardest it can speed up in m/s2:
// what its own physics reach flat out down a 10% hill, plus a quarter. The room server and the page both read this file, so
// they cannot disagree. The Autopilot, nitro and the loop track belong to Pursuit, which never goes online.
export type Tune='race'|'unleashed';
export const CAR_LIMITS:Readonly<Record<string,{top:Record<Tune,number>;lift:Record<Tune,number>;pull:Record<Tune,number>}>>={
${Object.entries(cars).map(row).join('\n')}
};
export const CAST_IDS:readonly string[]=[${cast.map(id=>`'${id}'`).join(',')}];
`;
}

export async function checkLimits() {
  if (await readFile(file,'utf8')!==limitsSource(await driveLimits()))
    throw Error('src/net/driveLimits.ts does not match the cars. Run node server/drive/limits.mjs');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  if (process.argv.includes('--check')) await checkLimits();
  else {
    const text=limitsSource(await driveLimits(process.env.DRIVE_GAME_ROOT ? resolve(process.env.DRIVE_GAME_ROOT) : home));
    if (process.argv.includes('--print')) process.stdout.write(text);
    else await writeFile(file,text);
  }
}
