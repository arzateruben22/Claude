import * as T from 'three';
import type { CarId, Quality } from '../preview/car';
import { ownerTestBuild } from '../game/settings';
import { IOS_APP } from '../platform';
import { onUltra, registerUltra, ultraSlot } from './bridge';
import { applyPearl,reduced } from './pearl';
import { HALO } from './rules';
import { haloCar,haloFitted,haloOn } from './haloDrive';
import { buildVespera, DONOR, VESPERA } from './vespera';
import { setPlate } from './finish';
import { contactPatch } from '../preview/car';
import { shapeFor } from '../preview/car-shape';
import { buildHover,hoverPose,type Study } from './hoverStudy';
import type { RevealStage } from '../preview/reveal';
import { WAKE_ONLY_SECONDS } from '../preview/reveal';

export const AURORA='aurora_wrap';
export type View='front'|'rear'|'roller';
// A compile-time gate lets Rollup omit the models from public and iOS builds.
// ownerTestBuild then restricts the remaining local build to the marked artifact.
declare global { const __PRIVATE_GARAGE__: boolean; }
export const PRIVATE_BUILD=typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ && !IOS_APP;
export const canStudy=(owner:boolean)=> PRIVATE_BUILD && owner && ownerTestBuild();
// The OC Halo's id as a body (rules.ts HALO, haloDrive.ts: which car wears it).
export const HALO_BODY='oc_halo';
export function fitted(car:string,earned=true,free=true){
  if(!free)return '';
  if(haloOn(car))return HALO_BODY;
  if(car===DONOR&&earned&&ultraSlot('body')===VESPERA)return VESPERA;
  return ultraSlot('paint')===AURORA?AURORA:'';
}
// The body a car wears in its pictures (the garage card and its live car, the menu's cards; owner, 2026-12-21): a fitted,
// earned one, or ''. A wrap is not a body. The OC Halo and the OC Monarch join here and in wearBody once they can be fitted.
export type Body = typeof VESPERA|typeof HALO_BODY;
/** a body whose model is in this build. The OC Halo's joins with its own branch: until then its picture stands on the cards and,
 *  in a test with its switch on, the shell of the car it was made on stands in for it on the road */
export const modelled=(b:Body)=>b!==HALO_BODY;
export const bodyName=(b:Body|'')=>b===VESPERA?'OC Vespera':b===HALO_BODY?'OC Halo':'';
/** its colour as a card's swatch shows it (the paint under it is not what the player sees) */
export const BODY_PAINT:Record<Body,{name:string;hex:number}>={[VESPERA]:{name:'Black cherry',hex:0x710b21},[HALO_BODY]:{name:'Liquid silver',hex:0xd2d5db}};
export function fittedBody(car:string,earned=true,vehicles:readonly string[]=[]):Body|'' {
  // (the menus show what the next drive has: the car the OC Halo drives as for this player now, not the one still on the road)
  if(haloFitted()&&car===haloCar(vehicles))return HALO_BODY;
  return car===DONOR&&fitted(car,earned)===VESPERA?VESPERA:'';
}
// The body over a showroom car: the donor's shell put away, the doors shut (the garage opens them) and the lamps at rest,
// freed with the stage.
export function wearBody(stage:Pick<RevealStage,'car'|'dispose'|'setDoors'>,body_:Body,q:Quality){
  if(!modelled(body_))return;
  const body=buildVespera(q==='high'),dispose=stage.dispose,frame=stage.setDoors;
  body.lamps(false,0,false);body.doors(0);
  replaceExterior(stage.car,body.group);
  stage.setDoors=k=>{frame?.(k);body.doors(k);};
  stage.dispose=()=>{body.dispose();dispose();};
}
/** The Aurora wrap over a showroom car, freed with its stage. */
export function wearPearl(stage:Pick<RevealStage,'car'|'dispose'>,id:CarId,q:Quality){
  const pearl=applyPearl(stage.car,id,q,!reduced()),dispose=stage.dispose;
  stage.dispose=()=>{pearl.dispose();dispose();};
}
/**
 * Which driver's door a car has (owner, 2026-12-21: "butterfly doors work accordingly"; preview/car-doors.ts):
 * butterfly on the two paid cars, the Rovente (the owner's ask for the Chad Pack car, 2026-11-16, brief-scarlatta.md)
 * and the OC Hypercar (2026-12-21: the flagship; its document gave it no opening doors, and getting out needs one), on
 * the OC Vespera body (its brief, OC_Ultra_Master/CLAUDE_MASTER_PROMPT.md) and on any car while the Ultra "Butterfly
 * doors" kit is equipped (rules.ts butterfly_doors, slot 'doors'); every other car an ordinary front-hinged door.
 */
export function carDoorKind(car:string,earned=true):'swing'|'butterfly'{
  if(car==='rossini-scarlatta'||car==='oc-hyper')return 'butterfly';
  const body=fitted(car,earned);
  if(body===VESPERA)return 'butterfly';
  if(body===HALO_BODY)return 'swing';
  return ultraSlot('doors')==='butterfly_doors'?'butterfly':'swing';
}
export function watchBodywork(fn:()=>void){
  const key=()=>[fitted(DONOR),fitted(HALO.before),fitted(HALO.after)].join('/');
  let k=key();
  return onUltra(()=>{const next=key();if(k!==next){k=next;fn();}});
}
registerUltra('garage');

// Keep the donor's contact patch stationary. The root owns the transform and
// the collision shape. Showroom G-buffer and body resources belong to its stage.
// The equipped plate and Pacific Tide (finish.ts parkedTrim names them) stay on the car too: whichever order the lot
// fits trim and body in, the Vespera never hides kit the player owns (review 2026-12-16).
const KEEP=new Set(['contact-shadow','parked-trim','ultra-plate','pacific-tide']);
export function replaceExterior(g:T.Group,next:T.Group){
  for(const o of g.children)if(!KEEP.has(o.name))o.visible=false;
  g.add(next);
  // the player's plate moves to the new body's own recess
  if(next.userData.plateAt){g.userData.plateAt=next.userData.plateAt;const p=g.getObjectByName('ultra-plate');if(p)setPlate(p,g.userData.plateAt);}
}
/** the equipped Vespera as the walking pages park it, without building the donor under it (null: not fitted). Its door
 *  is the body's own (g.userData.coachDoor, read by car-doors.ts addCarDoor) */
export function parkedVespera(id:CarId,q:Quality){
  if(fitted(id)!==VESPERA)return null;
  const g=new T.Group(),A=shapeFor(id).axle,v=buildVespera(q==='high',false,true);
  g.add(contactPatch(4.78,2.09,[[-A.trackF,A.zF],[A.trackF,A.zF],[-A.trackR,A.zR],[A.trackR,A.zR]],-.03),v.group);
  g.userData.materials={};g.userData.plateAt=v.group.userData.plateAt;g.userData.coachDoor=v.door;
  return g;
}
export function parkedBody(g:T.Group,id:CarId,q:Quality,earned=true){
  const style=fitted(id,earned);
  if(style===AURORA)applyPearl(g,id,q,false);
  if(style===VESPERA)replaceExterior(g,buildVespera(q==='high',false,true).group);
}

// An owner's study on the garage's stage: one stage with its lights, renderer and camera, never a second WebGL context.
// Nothing from this private stage is written to stills.
export function study(stage:RevealStage,design:Study,view:View,owner:boolean) {
  // A direct flag here also drops the import before minification.
  const prototype=typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ &&canStudy(owner)?buildHover(design):null;
  if(!prototype)return 0;
  const model=stage.car, pose=stage.pose, dispose=stage.dispose;
  const staticView=reduced(),rear=view==='rear';
  const rolling=view==='roller'&&!staticView;
  replaceExterior(model,prototype.group);model.add(prototype.ground);
  const marks:T.Mesh[]=[];
  if(rolling){
    const bars=new T.MeshBasicMaterial({color:0xb5c2ca});
    for(const x of [-1.27,1.27])for(let i=0;i<4;i++){
      const bar=new T.Mesh(new T.PlaneGeometry(.065,.36),bars);
      bar.rotation.x=-Math.PI/2;bar.position.set(x,.017,0);model.add(bar);marks.push(bar);
    }
  }
  const frame=(ms:number)=>{
    const v=hoverPose(ms,true,staticView,rolling);
    prototype.group.visible=prototype.ground.visible=!!v;
    if(v){prototype.group.position.y=v.y;prototype.group.rotation.x=v.pitch;}
    for(let i=0;i<marks.length;i++)marks[i].position.z=((i%4+ms*.003)%4)-2;
  };
  stage.pose=t=>{
    const base=pose(WAKE_ONLY_SECONDS,'wake');
    model.rotation.y=rear?Math.PI+.025:0;
    stage.camera.position.set(-6.65,1.24,-8.96);
    stage.camera.lookAt(.12,.86,.06);
    frame(t*1000);return base;
  };
  stage.dispose=()=>{marks[0]?.material && (marks[0].material as T.Material).dispose();prototype.dispose();dispose();};
  return staticView?0:rolling?4:WAKE_ONLY_SECONDS;
}
