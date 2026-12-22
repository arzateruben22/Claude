// The one source for what a car may do in an online room: how fast each car goes in each of its tunes, whether that tune
// can leave the ground, and which characters can drive. Written from the game's own cars (src/game/cars.ts topSpeed and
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

export async function driveLimits(root=home) {
  const {outputFiles}=await build({stdin:{resolveDir:root,contents:`
    export {CARS,topSpeed,tuneFor} from './src/game/cars';
    export {HOP} from './src/game/vehicle/HyperAbility';
    export {pickable} from './src/onfoot/cast';`},
    write:false,bundle:true,format:'esm',platform:'node',define:{'import.meta.env':'{}'}});
  const {CARS,topSpeed,tuneFor,HOP,pickable}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
  const cars={};
  for (const car of CARS) {
    const top={}, lift={};
    for (const [name,mode] of [['race','survival'],['unleashed','free']]) {
      const tune=tuneFor(car,mode);
      top[name]=topSpeed(tune);
      lift[name]=tune.ability==='hyper'?HOP.maxPeak:0;
    }
    cars[car.id]={top,lift};
  }
  return {cars,cast:pickable(true).map(c=>c.id)};
}

export function limitsSource({cars,cast}) {
  const row=([id,{top,lift}])=>`  '${id}': {top:{race:${top.race},unleashed:${top.unleashed}},lift:{race:${lift.race},unleashed:${lift.unleashed}}},`;
  return `// Made by node server/drive/limits.mjs from the game's own cars and cast. Do not edit: run it again.
// Top speeds on the flat in m/s, the highest a car's wheels may leave the road in m. The room server and the page both
// read this file, so they cannot disagree. The Autopilot, nitro and the loop track belong to Pursuit, which never goes online.
export type Tune='race'|'unleashed';
export const CAR_LIMITS:Readonly<Record<string,{top:Record<Tune,number>;lift:Record<Tune,number>}>>={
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
