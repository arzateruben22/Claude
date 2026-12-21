// The test rig fits the existing traffic shells. Neither is a drivable car ID.
// All geometry, animation and the rolling road live inside the private turntable.
import * as T from 'three';
import { Kit, mat } from '../preview/car-kit';
import { TRAFFIC_SPECS } from '../preview/traffic';
import { box,cabin,enamel,led,line,point,range,skin,solid,type P } from './coachGeometry';

export type Study = 'oc_monarch'|'oc_halo';
export const LIFT_MS=1400;
export function hoverPose(ms:number, allowed:boolean, reduced:boolean, rolling:boolean){
  if (!allowed||!Number.isFinite(ms)||ms<0) return null;
  if(reduced||rolling||ms>=LIFT_MS) return {y:.16,pitch:0};
  const ease=(t:number)=>t*t*(3-2*t);
  const t=ms/LIFT_MS;
  return {y:t<.65?.18*ease(t/.65):.18-.02*ease((t-.65)/.35),
    pitch:Math.sin(t*Math.PI*2)*Math.sin(Math.PI*t)**2*(1-t)*.024};
}
let cache:Record<string,T.Material>|undefined;
function palette(){return cache??={
  silver:enamel(0x9cabc2),obsidian:enamel(0x0d0b17), ruby:solid(0x481929,.35,.38),
  carbon:solid(0x101221,.42,.36),ivory:solid(0xffdeae,.06,.53),
  champagne:solid(0xe6ad5f,.78,.23), aluminium:solid(0xbbc7dd,.71,.22),
  glass:new T.MeshPhysicalMaterial({color:0x172136,roughness:.115,metalness:.31,transparent:true,
    opacity:.66,clearcoat:.88,side:T.DoubleSide,depthWrite:false}),
  black:solid(0x02040c,.18,.43), lamp:led(0xf0fcff,2.5),red:led(0xff1431,1.9),
  blue:led(0x67e9ff,2.5),warm:led(0xffb448,2),
};}
function signature(k:Kit,z:number,key:string){
  // Our split OC monogram, two crescents and a diagonal. No slatted grille.
  for (const x of [-.057,.054]){
    const path=range(17).map(t=>{
      const p=(x>0?.17:.01)*Math.PI+t*Math.PI*(x>0?1.66:1.98);
      return [x-.051*Math.cos(p)-.009*Math.sin(p),.605+.033*Math.sin(p),z] as P;
    });
    line(k,key,path,.007);
  }
}
export function buildHover(which:Study){
  const suv=which==='oc_monarch',spec=TRAFFIC_SPECS[suv?'suv':'coupe'],w=spec.wid/2,l=spec.len/2;
  const {roof,ws0,ws1,bl0,bl1}=spec;
  const k=new Kit(),group=new T.Group();group.name=which;
  const accent=suv?'champagne':'aluminium',paint=suv?'obsidian':'silver',gold=suv?'warm':'blue';
  cabin(k,suv?'suv':'coupe',suv?.167:.041);
  box(k,paint,w*2,.643,2*l,[0,.58,0],suv?.129:.229);
  box(k,'carbon',w*1.96,.136,2*l-.14,[0,.273,0],.062);
  const belt=(z:number)=>suv?.997-.042*Math.pow(z/l,4):.86+.027*Math.cos(z/l*Math.PI);
  for(const s of [-1,1]){
    skin(k,paint,30,t=>{
      const u=t*2-1,z=(l-.063)*u,b=belt(z),W=w*(1-.062*u**8);
      return [point(0,b+.026,z),point(s*W*.78,b+.032,z),point(s*W*.97,b+.012,z),
        point(s*W,b-.079,z),point(s*W*.99,b-.173,z)];
    },s===1);
    skin(k,'glass',6,t=>{
      const z=ws0+(ws1-ws0)*t, b=belt(ws0),h=b+t*(roof-b);
      return [point(0,h+.043,z),point(s*w*.5,h+.033,z),point(s*w*(.93-.115*t),h,z+.06)];
    },s===1);
    skin(k,'glass',8,t=>{
      const z=bl1+(bl0-bl1)*t,b=belt(bl1),h=b+t*(roof-b);
      return [point(0,h+.044,z),point(s*w*.5,h+.032,z),point(s*w*(.93-.115*t),h,z-.061)];
    },s!==1);
    skin(k,'glass',18,t=>{
      const z0=ws0+(bl1-ws0)*t,z1=ws1+(bl0-ws1)*t;
      return [point(s*w*.934,belt(z0),z0+.123*(.5-t)),point(s*w*.896,belt(z0)*.6+roof*.4,z0*.6+z1*.4),
        point(s*w*.815,roof,z1+.124*(.5-t))];
    },s===1,8);
    skin(k,suv?paint:'glass',21,t=>{
      const z=ws1+(bl0-ws1)*t,dy=.031*Math.sin(Math.PI*t);
      return [point(0,roof+.044+dy,z),point(s*w*.5,roof+.034+dy,z),
        point(s*w*.815,roof+dy,z+.124*(.5-t))];
    },s===1,7);
    const band:P[]=[[s*w*.93,belt(ws0),ws0+.061],[s*w*.82,roof-.007,ws1+.06],
      [s*w*.807,roof+.044,(ws1+bl0)/2],[s*w*.819,roof,bl0-.053],[s*w*.942,belt(bl1),bl1-.06]];
    line(k,paint,band,.051);
    line(k,accent,band.map(([x,y,z])=>[x+s*.047,y+.019,z]),.011);
    for(const a of suv?[.47,.835]:[.725]){
      const z=ws1+(bl0-ws1)*a;
      line(k,paint,[[s*w*.935,belt(z),z],[s*w*.899,(belt(z)+roof)/2,z],[s*w*.815,roof,z]],.036);
    }
    // A reflected scallop runs between the pads. Rounded door seams and a
    // floating sill break up the long wheel-less body in the quarter view.
    const side=s*(w+.006);
    line(k,accent,[[s*.887,.321,-l+.118],[side,.35,-l+.341],[side,.347,.14],
      [side,.354,l-.346],[s*.885,.322,l-.118]],.009);
    for(const z of suv?[ws0+.034,.423,1.49]:[ws0+.029,.637]){
      line(k,'black',[[s*w*.962,.866,z],[side,.671,z],[side,.466,z-.02],
        [side,.384,z+.015],[s*w*.989,.318,z+.102]],.004);
    }
    for(const z of suv?[.298,1.32]:[.43])box(k,accent,.029,.028,.168,[s*w,.721,z]);
    for(const z of [-spec.wb*.5,spec.wb*.5]){
      line(k,'carbon',[[side,.433,z-.313],[side,.45,z-.161],[side,.471,z+.097],[side,.538,z+.296]],.017,.036);
      line(k,gold,[[side+s*.02,.433,z-.313],[side+s*.023,.45,z-.161],[side+s*.03,.471,z+.097],
        [side+s*.035,.538,z+.296]],.003,.006);
    }
    // Soft diamond nose with a body-colour vertical split and diagonal inserts.
    line(k,accent,[[s*.029,.418,-l-.013],[s*.28,.462,-l-.017],[s*.525,.573,-l-.015],
      [s*.346,.744,-l-.011],[s*.08,.753,-l-.013]],.012);
    line(k,accent,[[s*.059,.493,-l-.017],[s*.246,.537,-l-.019],[s*.377,.615,-l-.015]],.009);
    for(const y of suv?[.677,.745]:[.692])
      line(k,'lamp',[[s*.445,y,-l-.017],[s*.799,y+.019,-l-.012],[s*(w-.023),y+.024,-l+.11],
        [s*w,y+.018,-l+.427]],.016);
    for(const z of [-spec.wb*.5,spec.wb*.5]){
      const x=s*spec.track*.83;
      if(suv){
        box(k,'carbon',.425,.109,.62,[x,.196,z],.049);
        box(k,gold,.366,.032,.572,[x,.145,z],.015);
      }else{
        k.add('carbon',new T.CylinderGeometry(.261,.259,.094,32),mat(x,.208,z));
        k.add(gold,new T.TorusGeometry(.232,.014,8,40),mat(x,.159,z,Math.PI/2));
      }
    }
  }
  box(k,'black',1.158,.397,.026,[0,.604,-l],.013);
  signature(k,-l-.026,accent);
  box(k,'black',1.593,.32,.024,[0,.595,l],.012);
  line(k,'red',[[-.72,.765,l+.026],[0,.762,l+.024],[.72,.765,l+.026],[.831,.594,l+.014],
    [.73,.428,l+.024],[0,.431,l+.024],[-.73,.428,l+.024],[-.831,.594,l+.014],[-.72,.765,l+.026]],.013);
  k.build(palette(),group,{shadow:key=>key===paint});
  const ground=new T.Group();
  const glow=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{tint:{value:new T.Color(suv?0xff9734:0x19cfff)}},
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 st;uniform vec3 tint;void main(){float p=clamp(1.-length(st-.5)*2.,0.,1.);gl_FragColor=vec4(tint,.9*p*p);}'});
  const g=new Kit();
  for(const s of [-1,1])for(const z of [-spec.wb*.5,spec.wb*.5])
    g.add('light',new T.PlaneGeometry(2.1,2.4),mat(s*spec.track*.83,.018,z,-Math.PI/2));
  g.build({light:glow},ground);
  return {group,ground,dispose:()=>glow.dispose()};
}
