import * as T from 'three';
import type { CarId, Quality } from '../preview/car';
import { ownerTestBuild } from '../game/settings';
import { IOS_APP } from '../platform';
import { onUltra, refreshUltra, registerUltra, ultraSlot } from './bridge';
import { applyPearl,reduced } from './pearl';
import { buildVespera, DONOR, VESPERA, vesperaWheel } from './vespera';
import { buildMonarch, DONOR as MONARCH_DONOR, HOVER as MONARCH_HOVER, MONARCH, RAISE } from './monarch';
import { buildHalo, DONOR as HALO_DONOR, DOOR_REAR, HALO as HALO_BODY, HOVER } from './halo';
import { HALO } from './rules';
import { haloCar,haloFitted,haloOn } from './haloDrive';
import type { CarDoor } from '../preview/car-doors';
import { setPlate } from './finish';
import { contactPatch } from '../preview/car';
import { shapeFor } from '../preview/car-shape';
import { hoverPose,type Study } from './hoverStudy';
import type { RevealStage } from '../preview/reveal';
import { WAKE_ONLY_SECONDS } from '../preview/reveal';

export const AURORA='aurora_wrap';
export type CustomerStyle = typeof AURORA|typeof VESPERA;
export type View='front'|'rear'|'roller';
// A compile-time gate lets Rollup omit the models from public and iOS builds.
// ownerTestBuild then restricts the remaining local build to the marked artifact.
// (__HALO__: the OC Halo's one switch, rules.ts HALO.on, as a flag that folds its model out of a build with it off: garageBuild.ts)
declare global { const __PRIVATE_GARAGE__: boolean; const __HALO__: boolean; }
export const PRIVATE_BUILD=typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ && !IOS_APP;
export const canStudy=(owner:boolean)=> PRIVATE_BUILD && owner && ownerTestBuild();
/** a body made for one car and worn over it: its own shell, cabin, lamps and driver's door */
export interface CoachBody {
  group:T.Group; door:CarDoor&{partner:CarDoor|null}; steering:T.Group|null;
  doors(a:number):void; lamps(brake:boolean,blink:number,reverse:boolean,elapsed?:number):void; dispose():void;
  /** a body that floats (halo.ts): the part that bobs over the sprung car, what lies on the road under it, its height */
  frame?:T.Group; ground?:T.Group;
  /** what the driver sees of it from the seat, in place of the donor's own shell (null: the donor's, painted as this one) */
  seat?:T.Group|null;
  float?(up:number,move?:boolean,bob?:number):void; glow?(run:number,night:number,gone:number):void; road?(wet:number,t:number):void;
}
export interface BodyRow {
  name:string; donor:CarId; door:'swing'|'butterfly';
  /** its colour as a card's swatch shows it, and the donor's shell under it (the bonnet the seat sees) */
  paint:{name:string;hex:number};
  /** it floats: its heights and times (null: it stands on wheels) */
  hover:{[K in keyof typeof HOVER]:number}|null;
  /** where the near hand takes the body's own sill on the way out (x, y in the car; without it the donor's: PlayerCar.holds) */
  sill?:[number,number];
  /** its own wheels (null: none), and the soft shadow under it on the walking pages (null: the body brings its own) */
  wheel:typeof vesperaWheel|null; patch:[number,number,number]|null;
  /** its own doorway's rear edge at the belt, z in the car's frame, where that is not the donor's (CabinStep.doorRear) */
  doorRear?:number;
  build(high:boolean,drive?:boolean,parked?:boolean):CoachBody;
  /** its glass is clear: the driver as the outside sees them (null: dark glass, the arms alone) */
  driver?():Promise<Pick<typeof import('./halo-driver'),'seatDriver'>>;
  /** how much higher its people sit than the donor's (m), seen from outside: the arms go up with them (PlayerCar) */
  raise?:number;
}
export { HALO_BODY };
export type Body = typeof VESPERA|typeof HALO_BODY|typeof MONARCH;
export type Worn = CustomerStyle|Body;
/** every body there is. The OC Halo's switch off (rules.ts): the direct flag drops its row, and its import, from every build */
export const BODIES:Partial<Record<Body,BodyRow>>={
  [VESPERA]:{name:'OC Vespera',donor:DONOR,door:'butterfly',paint:{name:'Black cherry',hex:0x710b21},hover:null,wheel:vesperaWheel,patch:[4.78,2.09,-.03],build:buildVespera},
  ...(typeof __HALO__ !== 'undefined' && __HALO__ ? {
    [HALO_BODY]:{name:'OC Halo',donor:HALO_DONOR,door:'swing',paint:{name:'Liquid silver',hex:0xd2d5db},hover:HOVER,sill:[-.885,.393],wheel:null,patch:null,doorRear:DOOR_REAR,build:buildHalo,driver:()=>import('./halo-driver')} satisfies BodyRow,
  } : {}),
  // (the OC Monarch: the owner's test build alone, whatever the Halo's switch says)
  ...(typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ ? {
    [MONARCH]:{name:'OC Monarch',donor:MONARCH_DONOR,door:'swing',paint:{name:'Obsidian',hex:0x3d1549},hover:MONARCH_HOVER,sill:[-.97,.57],wheel:null,patch:null,build:buildMonarch,driver:()=>import('./monarch-driver'),raise:RAISE} satisfies BodyRow,
  } : {}),
};
export const bodyRow=(id:string):BodyRow|null => BODIES[id as Body]??null;
export const bodyName=(id:string)=>bodyRow(id)?.name??'';
// A test's hook (Game.tryBody): the owner's test build can wear a body without a collection that has it. It lasts until the page
// closes, no screen offers it, and it is never written anywhere.
let tried:Body|''='';
export const triedBody=():Body|'' => typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__&&PRIVATE_BUILD&&ownerTestBuild()?tried:'';
export function tryBody(id:string){tried=id!==VESPERA&&bodyRow(id)?id as Body:'';refreshUltra();return triedBody();}
export function fitted(car:string,earned=true,free=true):Worn|''{
  if(!free)return '';
  const t=triedBody();
  if(t&&bodyRow(t)!.donor===car)return t;
  if(haloOn(car))return HALO_BODY;   // (the car it drives as, and the one its shell was made on: haloDrive.ts)
  if(car===DONOR&&earned&&ultraSlot('body')===VESPERA)return VESPERA;
  return ultraSlot('paint')===AURORA?AURORA:'';
}
// The body a car wears in its pictures (the garage card and its live car, the menu's cards; owner, 2026-12-21): a fitted,
// earned one, or ''. A wrap is not a body.
export function fittedBody(car:string,earned=true,vehicles:readonly string[]=[]):Body|'' {
  const t=triedBody(); if(t&&bodyRow(t)!.donor===car)return t;   // (the owner's try-on is what the drive will have: it goes first here as in fitted)
  // (the menus show what the next drive has: the car the OC Halo drives as for this player now, not the one still on the road)
  if(haloFitted()&&car===haloCar(vehicles))return HALO_BODY;
  const style=fitted(car,earned);
  return style===HALO_BODY&&!triedBody()?'':bodyRow(style)?style as Body:'';
}
// The body over a showroom car: the donor's shell put away, the doors shut (the garage opens them) and the lamps at rest,
// freed with the stage.
export function wearBody(stage:Pick<RevealStage,'car'|'dispose'|'setDoors'>,id:Body,q:Quality){
  const body=bodyRow(id)!.build(q==='high'),dispose=stage.dispose,frame=stage.setDoors;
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
  const row=bodyRow(fitted(car,earned)); if(row)return row.door;
  return ultraSlot('doors')==='butterfly_doors'?'butterfly':'swing';
}
export function watchBodywork(fn:()=>void){
  const key=()=>[...Object.values(BODIES).map(b=>fitted(b!.donor)),fitted(HALO.before)].join('/');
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
  // (a floating body brings its own shadow: the donor's has its four wheels in it)
  const own=!!next.userData.ownGround;
  for(const o of g.children)if(!KEEP.has(o.name)||(own&&o.name==='contact-shadow'))o.visible=false;
  g.add(next);
  // the player's plate moves to the new body's own recess
  if(next.userData.plateAt){g.userData.plateAt=next.userData.plateAt;const p=g.getObjectByName('ultra-plate');if(p)setPlate(p,g.userData.plateAt);}
}
/** the fitted body as the walking pages park it, without building the donor under it (null: none fitted). Its door
 *  is the body's own (g.userData.coachDoor, read by car-doors.ts addCarDoor) */
export function parkedCoach(id:CarId,q:Quality){
  const row=bodyRow(fitted(id)); if(!row)return null;
  const g=new T.Group(),A=shapeFor(id).axle,v=row.build(q==='high',false,true),p=row.patch;
  if(p)g.add(contactPatch(p[0],p[1],[[-A.trackF,A.zF],[A.trackF,A.zF],[-A.trackR,A.zR],[A.trackR,A.zR]],p[2]));
  g.add(v.group);
  g.userData.materials={};g.userData.plateAt=v.group.userData.plateAt;g.userData.coachDoor=v.door;
  return g;
}
export function parkedBody(g:T.Group,id:CarId,q:Quality,earned=true){
  const style=fitted(id,earned),row=bodyRow(style);
  if(style===AURORA)applyPearl(g,id,q,false);
  if(row)replaceExterior(g,row.build(q==='high',false,true).group);
}

// An owner's study on the garage's stage: one stage with its lights, renderer and camera, never a second WebGL context.
// Nothing from this private stage is written to stills.
export function study(stage:RevealStage,design:Study,view:View,owner:boolean,q:Quality='high') {
  // (the design as it is driven, its own body: atelier.ts BODIES. A direct flag here also drops it before minification)
  const row=typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ &&canStudy(owner)?bodyRow(design):null;
  if(!row)return 0;
  const car=row.build(q==='high'),model=stage.car,pose=stage.pose,dispose=stage.dispose;
  const staticView=reduced(),rear=view==='rear';
  const rolling=view==='roller'&&!staticView;
  car.lamps(false,0,false);car.doors(0);
  replaceExterior(model,car.group);
  const marks:T.Mesh[]=[];
  if(rolling){
    const bars=new T.MeshBasicMaterial({color:0xb5c2ca});
    for(const x of [-1.27,1.27])for(let i=0;i<4;i++){
      const bar=new T.Mesh(new T.PlaneGeometry(.065,.36),bars);
      bar.rotation.x=-Math.PI/2;bar.position.set(x,.017,0);model.add(bar);marks.push(bar);
    }
  }
  const frame=(ms:number)=>{
    // (it rises off its pads as it is shown, then floats)
    const v=hoverPose(ms,true,staticView,rolling);
    if(v)car.float?.(Math.min(1,v.y/.16));
    for(let i=0;i<marks.length;i++)marks[i].position.z=((i%4+ms*.003)%4)-2;
  };
  stage.pose=t=>{
    const base=pose(WAKE_ONLY_SECONDS,'wake');
    model.rotation.y=rear?Math.PI+.025:0;
    stage.camera.position.set(-6.65,1.9,-8.96);
    stage.camera.lookAt(.12,.98,.06);
    frame(t*1000);return base;
  };
  stage.dispose=()=>{marks[0]?.material && (marks[0].material as T.Material).dispose();car.dispose();dispose();};
  return staticView?0:rolling?4:WAKE_ONLY_SECONDS;
}
