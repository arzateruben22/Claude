import {OxfordGround} from './contact';
import {B,BONES} from '../people/body';
import type {Bone} from 'three';
import {DEG,clamp,smooth} from '../people/math';

type Axis=[number,number,number];
const X:Axis=[1,0,0],Y:Axis=[0,1,0],Z:Axis=[0,0,1];
type Rotate=(index:number,axis:Axis,radians:number)=>void;

// Only the full-height driver opts in. The foot planner owns contacts and IK.
// Carry the shoulder through heel strike instead of waiting for the opposite
// shoe to catch up. Follow the actual planted feet through starts and stops.
export class ChadStride{
  readonly ground=new OxfordGround();
  private pump=0;
  private drive=0;
  private follow=0;
  private trail=0;
  private roll=0;
  private lean=0;
  private braking=0;
  private priorY=0;
  private priorDt=0;
  private balance=0;

  // Capture the pose before a venue adds a hand gesture or an accessory.
  // Repeated draws of a controller tick start from the same unmodified pose.
  private readonly drawn=new Float64Array(3+4*BONES.length);
  private clock?:object;
  remember(clock:object,bones:Bone[]){
    this.clock=clock;
    bones[0].position.toArray(this.drawn);
    for(let i=0;i<BONES.length;i++)bones[i].quaternion.toArray(this.drawn,3+4*i);
  }
  repeat(clock:object,bones:Bone[]){
    if(this.clock!==clock){this.remember(clock,bones);return}
    bones[0].position.fromArray(this.drawn);
    for(let i=0;i<BONES.length;i++)bones[i].quaternion.fromArray(this.drawn,3+4*i);
  }

  // The reach solver can hold the pelvis down until the precise instant
  // the last heel rises. Ease out with the velocity actually achieved on
  // the previous frame. A planted Oxford still wins over any desired rise.
  recoverHeight(from:number,to:number,dt:number){
    const velocity=this.priorDt>0?(from-this.priorY)/this.priorDt:0;
    const limit=velocity+12*(this.priorDt+dt)*.5;
    this.priorY=from;
    this.priorDt=dt;
    if(dt<=0||Math.abs(velocity)>1.5)return to;
    return Math.min(to,from+Math.max(-.21,limit)*dt);
  }
  support(offset:number,dt:number){
    this.balance+=(offset-this.balance)*(1-Math.exp(-dt/.028));
    return this.balance;
  }

  impact=0;
  // Carry the hips through the stance, most on a light jog. At sprint
  // speed the long trailing leg needs the extra room for toe-off.
  advance=0;
  get swing(){return this.drive}
  get effort(){return this.pump>.001?this.pump:0}

  // Oxford outsole, from the lowest cross section in trousers.ts. The
  // ankle lies 63 mm behind its centre. The forward pivot is the end
  // of the sole, not the shorter ball of the generic foot.
  pivot(pitch:number){return pitch>=0 ? .207 : -.081}
  seatPitch(gap:number,ankle:number){
    const toe=this.pivot(0),radius=Math.hypot(ankle,toe);
    // Grounded toe requires ankle*cos(theta) + toe*sin(theta) = seat gap + ankle.
    return Math.min(Math.PI/6,Math.asin(Math.min(1,(ankle+gap)/radius))-Math.atan2(ankle,toe));
  }
  transferHeight(t:number,side:number){
    // A brief heel release as the seat takes the weight, one side leading.
    const u=clamp((t-(side ? .26 : .03))/.71,0,1);
    return .018*Math.sin(Math.PI*u)**2;
  }
  // Eased speed lags a quick release of the stick. If the final swing
  // advances only by distance / eased speed, a long step can freeze in
  // mid-air. Keep time through the last step, then shorten the landing
  // and let the knees straighten gradually as the rear shoe leaves.
  phaseStep(normal:number,dt:number,cycle:number,accel:number){
    return normal+clamp((-accel-2)/3,0,1)*Math.max(0,dt/cycle-normal);
  }
  // Switching from run to walk expands the support interval. A foot
  // already in the air can fall inside it. Give that shoe a full swing
  // instead of snapping it down in the contact correction interval.
  finalSwing(u:number,planned:number,stance:boolean,dt:number){
    if(stance)return Math.min(1,u+dt/.31);
    // Keep the ankle moving if the gait clock slows. Only an actual
    // touchdown can take the last four percent of the step.
    return Math.max(planned,Math.min(.96,u+1.7*dt));
  }
  get reach(){return 1-.16*this.braking}
  get riseTime(){return .05+.115*this.braking}
  cycle(speed:number,run:number,accel=0){
    this.braking=smooth(1,4.2,-accel);
    const walk=1.63+.41*(Math.min(1.95,speed)-1.28);
    const steps=2.72+.24*(speed-2.6)+.405*smooth(2.5,3,speed);
    return 2/(walk+run*(steps-walk));
  }
  recovery(u:number,run:number,speed:number){
    // Keep the following shoe behind the body until the supporting knee
    // loads. Meet the same landing point with the same velocity at both
    // ends. Nothing shifts once a shoe is planted.
    const sprint=clamp((speed-2.5)/1.25,0,1);
    const lag=run*(.036+.019*sprint)*Math.sin(Math.PI*u)**2*(2.27-1.84*u);
    return u+.87*u**5*(1-u)-lag;
  }
  absorb(phase:number,g:number,run:number,speed:number){
    const walking=(1-run)*.047*clamp((speed-.5)/.8,0,1);
    const running=run*(.013+.027*clamp((speed-2.7)/1.3,0,1));
    const drop=.5+.5*Math.cos(4*Math.PI*(phase+.054));
    // Load the knee as he lands, then let the toe finish the push.
    const support=.5+.5*Math.cos(4*Math.PI*(phase-.086));
    return g*(drop*drop*(walking+running)-.004*run*support);
  }
  relaxed(R:Rotate,t:number,weight:number){
    for(let i=0;i<2;i++){
      const arm=i?B.armR:B.armL,side=i?-1:1;
      const settle=weight*(i?3.2:5.4)+weight*1.35*Math.sin(t*1.74+side);
      R(arm,Z,side*2.28*weight*DEG);
      R(arm,X,settle*.57*DEG);
      // As the elbow softens the palm hangs slightly in front of the
      // thigh. Let the watch side finish a little farther in.
      R(arm+1,X,-(settle+weight*(i?4.7:6.3))*DEG);
      R(arm+1,Z,-side*weight*(i?1.70:2.15)*DEG);
      R(arm+2,X,-.36*settle*DEG);
      R(arm+3,Z,-side*(10*weight+settle)*DEG);
    }
  }
  pose(R:Rotate,dt:number,sw:number,g:number,run:number,speed:number,accel:number,
       height:number,forward:number,lateral:number,phase:number){
    this.impact=Math.sin(4*Math.PI*(phase-.057));
    this.pump+=(g*run-this.pump)*(1-Math.exp(-dt/.114));
    const pump=this.pump,energy=Math.min(1,speed/1.25);
    const sprint=clamp((speed-2.65)/1.45,0,1)*pump;
    this.advance=forward*(.058*pump-.013*sprint);
    // Speed the hands through the middle of the arc. Keep the opposite
    // arm visible for an extra beat when a shoe comes down. Blend back
    // to the actual feet when slowing or changing direction.
    const c=-Math.cos(2*Math.PI*(phase+.027+.067*pump));
    const wave=c*(1+.16*(1-c*c))*g*forward;
    const swing=sw+(.78*energy)*(wave-sw);
    this.drive+=(swing-this.drive)*(1-Math.exp(-dt/.043));
    this.follow+=(this.drive-this.follow)*(1-Math.exp(-dt/.089));
    this.trail+=(this.follow-this.trail)*(1-Math.exp(-dt/.079));
    this.roll+=(clamp(height/.072,-1,1)*g-this.roll)*(1-Math.exp(-dt/.062));
    const {drive,roll}=this;
    const load=forward*(1.4*g+16.5*pump+4.1*sprint+clamp(accel*.86,-3,4.1)*g);
    this.lean+=(load-this.lean)*(1-Math.exp(-dt/.109));
    const lean=this.lean*DEG;
    // Counter-rotate through the spine. Let the eyes keep the road level
    // while the shoulders turn, drop and lead into the next step.
    R(B.hips,Y,(4.85+1.1*pump)*sw*DEG);
    R(B.hips,Z,roll*1.48*DEG);
    R(B.spine,Z,(-.86*roll-3*lateral*g)*DEG);
    R(B.spine,Y,-3.35*drive*DEG);
    R(B.chest,Y,-(9.7+.5*pump)*drive*DEG);
    R(B.chest,Z,(-1.28*roll+(.55-1.24*(1-pump))*drive)*DEG);
    R(B.spine,X,.62*lean);
    R(B.chest,X,.38*lean-1.52*g*DEG);
    R(B.neck,X,-(.49+.18*pump)*lean);
    R(B.head,X,-(.33-.23*pump)*lean-(1.75*g-.97*pump)*DEG);
    R(B.neck,Y,(7.4+.25*pump)*drive*DEG);
    R(B.head,Z,(.64*roll-(.4-1.02*(1-pump))*drive)*DEG);
    for(let i=0;i<2;i++){
      const side=i?-1:1,arm=i?B.armR:B.armL;
      const reach=drive*side,follow=this.follow*side,trail=this.trail*side;
      const sweep=(19.9*energy+15.7*pump+8.7*sprint)*(i?1:.956);
      const ahead=Math.max(0,reach),behind=Math.max(0,-reach);
      // Each arm has a slightly different carriage. The upper arm reverses
      // first, the elbow folds on the return and the watch follows last.
      R(arm-1,Y,side*(3.9*g-(4.5-.6*pump)*reach)*DEG);
      R(arm-1,Z,side*(-1.76*g+1.02*pump+1.4*reach+2.25*(reach-follow))*DEG);
      R(arm,Z,side*(2.28*g+3.67*pump+3.4*behind+.8*sprint-4.2*ahead*pump)*DEG);
      R(arm,X,((i?5.5:7.1)*g+(.4+2.4*behind)*pump-sweep*reach-26.5*pump*ahead)*DEG);
      R(arm,Y,-side*(1.8+13.8*ahead)*pump*DEG);
      const walk=(i?12.7:15.6)*g+11.8*follow+3.2*(follow-reach);
      const chase=(i?69.8:71.7)+14.5*reach+12.2*follow+3.7*sprint;
      R(arm+1,X,-(walk*(1-pump)+pump*chase)*DEG);
      // Let the wrist finish its arc as the elbow reverses. Roll the
      // palm inward as the hand comes up and relax the fingers behind.
      const settle=(i?1:.94)*(6.8*(reach-follow)-4.6*trail);
      R(arm+2,X,(-1.75*g+settle-.7*pump)*DEG);
      R(arm+2,Y,side*(4.2*trail-8.3*pump-2.2*ahead)*DEG);
      R(arm+2,Z,-side*(1.12*g+1.9*pump+1.83*trail)*DEG);
      R(arm+3,X,-(9.8*g+4.7*pump)*DEG);
      R(arm+3,Z,-side*(15*g+35*pump+4.3*trail+1.8*follow)*DEG);
      R(arm+4,Z,-side*(5*g+19*pump+2.7*trail)*DEG);
    }
  }
}
