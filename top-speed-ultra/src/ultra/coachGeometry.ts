// Car axes: right +X, up +Y, nose -Z. File all rigid parts by material into the
// existing car kit so, for instance, every chrome insert costs one draw together.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Kit, gridGeo, tubeGeo, mat } from '../preview/car-kit';

export type P = [number,number,number];
export const point = (x:number,y:number,z:number) => new T.Vector3(x,y,z);
export const range = (n:number) => Array.from({length:n+1}, (_,i) => i/n);
export const solid = (color:number, metalness=.58, roughness=.21) =>
  new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide});
export const enamel = (color:number) =>
  new T.MeshPhysicalMaterial({color,metalness:.46,roughness:.205,clearcoat:1,clearcoatRoughness:.058,side:T.DoubleSide});
export const led = (color:number, power=1) => new T.MeshBasicMaterial({
  color:new T.Color(color).multiplyScalar(power),side:T.DoubleSide,toneMapped:false,
});
export function line(k:Kit,key:string,points:P[],radius:number,last=radius) {
  const spline=new T.CatmullRomCurve3(points.map(p=>point(...p)));
  const path=spline.getPoints(Math.max(8,3*points.length));
  k.add(key,tubeGeo(path,i=>radius+(last-radius)*i/(path.length-1),7));
}
export function box(k:Kit,key:string,w:number,h:number,d:number,c:P,r=.012,pitch=0,yaw=0,roll=0) {
  k.add(key,new RoundedBoxGeometry(w,h,d,1,r),mat(...c,pitch,yaw,roll));
}
// Smooth the transverse sections for coherent highlights down the entire
// body. The section spacing is uniform longitudinally, even across a hinge.
export function skin(k:Kit,key:string,steps:number,station:(t:number)=>T.Vector3[],flip=false,samples=18) {
  const rows=range(steps).map(t=>new T.CatmullRomCurve3(station(t)).getPoints(samples));
  k.add(key,gridGeo(rows,{flip}));
}
export function cabin(k:Kit,car:'coupe'|'suv',rise=0) {
  for (const s of [-1,1]){
    const x=s*.37;
    box(k,'ivory',.44,.47,.135,[x,.64+rise,.44],.063,.21);
    box(k,'ivory',.47,.14,.48,[x,.36+rise,.17],.065,.1);
    box(k,'ivory',.285,.19,.14,[x,.964+rise,.52],.051,.19);
    for(const b of [-1,1]) {
      box(k,'ivory',.095,.475,.2,[x+b*.194,.64+rise,.379],.045,.215,b*.28);
      line(k,'ruby',[[x+b*.14,.48+rise,.322],[x+b*.13,.66+rise,.364],[x+b*.105,.859+rise,.405]],.005);
    }
    if(car==='suv')box(k,'ivory',.29,.19,.15,[x,1.11+rise,1.43],.05,.16);
  }
  box(k,'ruby',1.58,.205,.38,[0,.675+rise,-.673],.085);
  box(k,'ivory',1.50,.135,.34,[0,.575+rise,-.6],.065);
  box(k,'carbon',.205,.15,1.04,[0,.45+rise,-.012],.055);
  k.add('ruby',new T.DodecahedronGeometry(.045),mat(0,.563+rise,-.14));
  k.add('carbon',new T.TorusGeometry(.176,.019,8,30),mat(-.37,.69+rise,-.315,-.255));
  box(k,'carbon',.34,.069,.05,[-.37,.69+rise,-.315],.024);
}
