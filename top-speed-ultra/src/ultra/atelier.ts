import * as T from 'three';
import type { CarId, Quality } from '../preview/car';
import { ownerTestBuild } from '../game/settings';
import { IOS_APP } from '../platform';
import { onUltra, registerUltra, ultraSlot } from './bridge';
import { applyPearl,reduced } from './pearl';
import { buildVespera, DONOR, VESPERA } from './vespera';
import { setPlate } from './finish';
import { contactPatch } from '../preview/car';
import { shapeFor } from '../preview/car-shape';
import { buildHover,hoverPose,type Study } from './hoverStudy';
import type { RevealStage } from '../preview/reveal';
import { WAKE_ONLY_SECONDS } from '../preview/reveal';

export const AURORA='aurora_wrap';
export type CustomerStyle = typeof AURORA|typeof VESPERA;
export type Design = CustomerStyle | Study;
export type View='front'|'rear'|'doors'|'roller';
// A compile-time gate lets Rollup omit the models from public and iOS builds.
// ownerTestBuild then restricts the remaining local build to the marked artifact.
declare global { const __PRIVATE_GARAGE__: boolean; }
export const PRIVATE_BUILD=typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ && !IOS_APP;
export const canStudy=(owner:boolean)=> PRIVATE_BUILD && owner && ownerTestBuild();
export const isAppearance=(id:string):id is CustomerStyle => id===AURORA||id===VESPERA;
export function fitted(car:string,earned=true,free=true){
  if(!free)return '';
  if(car===DONOR&&earned&&ultraSlot('body')===VESPERA)return VESPERA;
  return ultraSlot('paint')===AURORA?AURORA:'';
}
// The body a car wears in its pictures (the garage card and its live car, the menu's cards; owner, 2026-12-21): a fitted,
// earned one, or ''. A wrap is not a body. The OC Halo and the OC Monarch join here and in wearBody once they can be fitted.
export type Body = typeof VESPERA;
/** its colour as a card's swatch shows it (the paint under it is not what the player sees) */
export const BODY_PAINT:Record<Body,{name:string;hex:number}>={[VESPERA]:{name:'Black cherry',hex:0x710b21}};
export function fittedBody(car:string,earned=true):Body|'' {
  const style=fitted(car,earned);
  return style===VESPERA?style:'';
}
// The body over a showroom car: the donor's shell put away, the doors shut and the lamps at rest, freed with the stage.
export function wearBody(stage:Pick<RevealStage,'car'|'dispose'>,_body:Body,q:Quality){
  const body=buildVespera(q==='high'),dispose=stage.dispose;
  body.lamps(false,0,false);body.doors(0);
  replaceExterior(stage.car,body.group);
  stage.dispose=()=>{body.dispose();dispose();};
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
  if(fitted(car,earned)===VESPERA)return 'butterfly';
  return ultraSlot('doors')==='butterfly_doors'?'butterfly':'swing';
}
export function watchBodywork(fn:()=>void){
  const key=()=>[fitted(DONOR),fitted('rossini-gt')].join('/');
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

// Reuse a single preview stage with its lights, renderer and camera, never a
// second WebGL context. Nothing from this private stage is written to stills.
export function study(stage:RevealStage,id:CarId,q:Quality,design:Design,view:View,owner:boolean) {
  const model=stage.car, pose=stage.pose, dispose=stage.dispose;
  const staticView=reduced(),rear=view==='rear';
  const rolling=view==='roller'&&!staticView;
  const paint=design===AURORA?applyPearl(model,id,q,!staticView):null;
  const car=design===VESPERA && id===DONOR?buildVespera(q==='high'):null;
  // A direct flag here also drops the import before minification.
  const prototype=typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ &&canStudy(owner)&&!isAppearance(design)?buildHover(design):null;
  if (car)replaceExterior(model,car.group);
  if (prototype){replaceExterior(model,prototype.group);model.add(prototype.ground);}
  const marks:T.Mesh[]=[];
  if(prototype&&rolling){
    const bars=new T.MeshBasicMaterial({color:0xb5c2ca});
    for(const x of [-1.27,1.27])for(let i=0;i<4;i++){
      const bar=new T.Mesh(new T.PlaneGeometry(.065,.36),bars);
      bar.rotation.x=-Math.PI/2;bar.position.set(x,.017,0);model.add(bar);marks.push(bar);
    }
  }
  const duration=rolling?4:WAKE_ONLY_SECONDS;
  const frame=(ms:number)=>{
    paint?.frame(ms);
    if(car){
      car.lamps(false,0,false,ms);
      const t=Math.min(ms/920,1);car.doors(view==='doors'?t*t*(3-2*t):0);
    }
    if(prototype){
      const v=hoverPose(ms,true,staticView,rolling);
      prototype.group.visible=prototype.ground.visible=!!v;
      if(v){prototype.group.position.y=v.y;prototype.group.rotation.x=v.pitch;}
    }
    for(let i=0;i<marks.length;i++)marks[i].position.z=((i%4+ms*.003)%4)-2;
  };
  stage.pose=t=>{
    const base=pose(WAKE_ONLY_SECONDS,'wake');
    model.rotation.y=rear?Math.PI+.025:view==='doors'?-.28:0;
    if(prototype||view==='doors'){
      stage.camera.position.set(-6.65,view==='doors'?2.23:1.24,-8.96);
      stage.camera.lookAt(.12,.86,.06);
    }
    frame(t*1000);return base;
  };
  stage.dispose=()=>{marks[0]?.material && (marks[0].material as T.Material).dispose();
    paint?.dispose();car?.dispose();prototype?.dispose();dispose();};
  return staticView?0:duration;
}
