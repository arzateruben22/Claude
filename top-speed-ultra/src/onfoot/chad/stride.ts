import {B} from '../people/body';
import {DEG,clamp} from '../people/math';

type Axis=[number,number,number];
const X:Axis=[1,0,0],Y:Axis=[0,1,0],Z:Axis=[0,0,1];
type Rotate=(index:number,axis:Axis,radians:number)=>void;

// Only the full-height driver opts in. The foot planner owns timing, ground
// contacts and IK. His shoulders follow the actual leading foot, including
// when the player interrupts a step or changes direction.
export class ChadStride{
  private pump=0;
  private drive=0;
  private follow=0;
  private roll=0;
  private lean=0;

  cycle(speed:number,run:number){
    const walk=1.63+.41*(Math.min(1.95,speed)-1.28);
    return 2/(walk+run*(2.62+.17*(speed-2.6)-walk));
  }
  pose(R:Rotate,dt:number,sw:number,g:number,run:number,speed:number,accel:number,
       height:number,forward:number,lateral:number){
    this.pump+=(g*run-this.pump)*(1-Math.exp(-dt/.102));
    this.drive+=(sw-this.drive)*(1-Math.exp(-dt/.036));
    this.follow+=(this.drive-this.follow)*(1-Math.exp(-dt/.065));
    this.roll+=(clamp(height/.058,-1,1)*g-this.roll)*(1-Math.exp(-dt/.053));
    const {drive,roll,pump}=this;
    const energy=Math.min(1,speed/1.25);
    const load=forward*(1.05*g+7.8*pump+clamp(accel*.93,-2.5,4.2)*g);
    this.lean+=(load-this.lean)*(1-Math.exp(-dt/.087));
    const lean=this.lean*DEG;
    // Lead from the hips. Resolve the opposite shoulder rotation through
    // both spine joints, with a steady eye line and a slightly raised chin.
    R(B.hips,Y,(4.85+1.1*pump)*sw*DEG);
    R(B.hips,Z,roll*1.48*DEG);
    R(B.spine,Z,(-.93*roll-3*lateral*g)*DEG);
    R(B.spine,Y,-3.1*drive*DEG);
    R(B.chest,Y,-(6.35+2.9*pump)*drive*DEG);
    R(B.chest,Z,-.98*roll*DEG);
    R(B.spine,X,.62*lean);
    R(B.chest,X,.38*lean-1.52*g*DEG);
    R(B.neck,X,-.46*lean);
    R(B.head,X,-.32*lean-(1.75*g-.97*pump)*DEG);
    R(B.neck,Y,(3.9+1.95*pump)*drive*DEG);
    R(B.head,Z,.4*roll*DEG);
    for(let i=0;i<2;i++){
      const side=i?-1:1,arm=i?B.armR:B.armL;
      const reach=drive*side,follow=this.follow*side;
      const sweep=(15*energy+18*pump)*(i?1:.96);
      R(arm-1,Y,side*(4.1*g-1.65*reach)*DEG);
      R(arm-1,Z,side*(-.86*g+.85*reach)*DEG);
      R(arm,Z,side*(.97*g+4.9*pump)*DEG);
      R(arm,X,(2.5*g+4.1*pump-sweep*reach)*DEG);
      R(arm,Y,-side*(3.1+7.5*Math.max(0,reach))*pump*DEG);
      // The forearm is already flexed 13 degrees in the master. Close the
      // elbow by another ~68 degrees in a jog. Let the hand lag the wrist.
      R(arm+1,X,-(2.2*g+6*Math.max(0,follow)+65*pump+6*pump*reach)*DEG);
      R(arm+2,X,(-3.8*follow+1.6*g+3.1*pump)*DEG);
      R(arm+2,Y,side*(2.7*follow-7*pump)*DEG);
      R(arm+3,X,-(9*g+4*pump)*DEG);
      R(arm+3,Z,-side*(3*g+29*pump)*DEG);
      R(arm+4,Z,-side*(3*g+7*pump)*DEG);
    }
  }
}
