// Real rig and animator without a renderer. Node 24, no new test dependencies.
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../',import.meta.url));
export async function loadRig(src = root) {
  const out = resolve(root,'tests/out/motion/kits/'+process.pid+'-'+(src===root?'local':'control')+'.mjs');
  await build({stdin:{contents:`
    export * as Three from 'three';
    export { makeSkeleton } from './src/onfoot/people/skeleton';
    export { B, BONES } from './src/onfoot/people/body';
    export { Animator } from './src/onfoot/people/anim';
    export { Player, STEP } from './src/onfoot/lot57/player';
    ${src===root ? "export {strideStyle,regularSeed} from './src/onfoot/people/strideStyle';export {NAME_INFO} from './src/onfoot/guests/names';export {startBeat,stopBeat,advanceBeat} from './src/onfoot/engine/dance-clock'; export {DANCES,STAFF_CLIPS} from './src/onfoot/engine/sim/clips'; export { signals } from './src/onfoot/people/gesture'; export { Utterance } from './src/onfoot/people/utterance'; export { holdArm } from './src/onfoot/engine/hold-pose'; export { meet, handPoint, reachPalm } from './src/onfoot/people/meeting'; export { socialAct, socialStart } from './src/onfoot/people/resting';" : ""}
    export { castPerson } from './src/onfoot/cast';
    export { LOOKS } from './src/onfoot/blocky/spec';
    export { blockyRig, layout, HAND_GROW, inSuit } from './src/onfoot/blocky/figure';
    export { HandRig } from './src/onfoot/blocky/figure-hands';
    export { SUIT_GROW } from './src/onfoot/blocky/shape';
    export { ClipLayer, CLIP_SECONDS } from './src/onfoot/engine/sim/clips';
  `,resolveDir:src},format:'esm',platform:'node',bundle:true,outfile:out,loader:{'.glb':'dataurl','.webp':'empty'}});
  return import(pathToFileURL(out).href);
}

export const G = await loadRig();
export const { Three, B, BONES } = G;
export const cast = ['mateo-reyes','danny-tran','marcus-bell','kate-morgan','leila-farahani','jas-cruz','chad'];
export function actor(id,seed,game=G) {
  const look = game.LOOKS[id], dims = game.layout(look);
  const rig = game.blockyRig(look,dims);
  const sk = game.makeSkeleton(rig), opts = game.castPerson(id,seed);
  const anim = new game.Animator(rig,opts.body,opts.seed);
  anim.hinge = id==='chad'; anim.stance = dims.stance??null;
  const group = new game.Three.Group();
  group.add(sk.root);
  group.userData.blocky = id;
  const head = out=>sk.bones[B.head].getWorldPosition(out);
  const update = dt=>anim.update(dt,sk.bones,sk.rest,head,group);
  update(0);
  return {group,sk,anim,rig,dims,update};
}
export const broken = process.argv.includes('--break');
export function range(values) {return Math.max(...values)-Math.min(...values)}
