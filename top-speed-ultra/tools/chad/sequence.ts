// A review set, independent of the game bundle. Actual game door and actor.
// The movement planner always receives 60 Hz, even on a software renderer.
import * as T from 'three';
import {buildCar} from '../../src/preview/car';
import {addCarDoor} from '../../src/preview/car-doors';
import {castPerson} from '../../src/onfoot/cast';
import {realDriver} from '../../src/onfoot/chad/actor';
import {B} from '../../src/onfoot/people/body';
import {gesture} from '../../src/onfoot/chad/gesture';

const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas')!,antialias:false,preserveDrawingBuffer:true});
renderer.setSize(832,468,false);
renderer.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(26,16/9,.05,70);
scene.background=new T.Color(0x404764);
scene.fog=new T.FogExp2(0x8b7d95,.034);
scene.add(new T.HemisphereLight(0xc3daff,0x8b6774,1.24));
for(const [color,power,x,y,z] of [[0xffe4c7,2.33,1.5,2.3,3],[0xc1ddff,2.1,1.5,2,-3],[0xffaf7d,.98,-3,.9,1]]){
  const lamp=new T.DirectionalLight(color,power);lamp.position.set(x,y,z);scene.add(lamp);
}
const floor=new T.Mesh(new T.PlaneGeometry(160,160),new T.MeshStandardMaterial({color:0x655f65}));
floor.rotation.x=-Math.PI/2;floor.position.y=-.005;scene.add(floor);
const box=new T.BoxGeometry(1,1,1);
const walls:T.Mesh[]=[];
function block(x:number,y:number,z:number,w:number,h:number,d:number,c:number,emit=false){
  const m=new T.Mesh(box,emit?new T.MeshBasicMaterial({color:c,toneMapped:false}):new T.MeshStandardMaterial({color:c}));
  m.scale.set(w,h,d);m.position.set(x,y,z);walls.push(m);scene.add(m);
}
for(let k=-6;k<22;k++){
  const z=2.8*k;
  block(-4.9,1.25,z,.1,3.8,2.8,0x1e2331);
  block(-4.55,.15,z,.84,.32,2.8,0xc0a894);
  block(-4.65,1.3,z,.5,3.9,.45,0x554448);
  block(-4.393,1.4,z,.02,1.14,.052,0xffc27b,true);
  block(-4.52,2.98,z,.8,.2,2.8,0x322831);
  block(-4.11,2.9,z,.022,.033,2.8,0xffc681,true);
  block(-4.83,.7,z+1.33,.04,.042,2.25,0x967472);
  block(-4.83,2.45,z+1.33,.04,.042,2.25,0x967472);
  block(-2.74,-.003,z,.029,.002,2.8,0xbdb1aa);
  block(1.84,-.003,z,.029,.002,2.8,0xbdb1aa);
  block(-.47,-.003,z,4.55,.002,.015,0x494048);
}
// Batch the repeated architectural bays. They never move.
for(let j=0;j<8;j++){
  // Low perimeter offices behind the arrival court.
  block(4*j-8,1,-14,3.99,2.65+j%3*.4,.33,0x292b39);
  block(4*j-8,1.23,-13.82,3.46,1.1,.1,j%2?0xd2a78d:0x606686);
  block(4*j-8,1.23,-13.75,.14,1.43,.09,0x292b39);
}
const groups=new Map<string,T.Mesh[]>();
for(const m of walls){
  const mat=m.material as T.MeshBasicMaterial,key=mat.type+mat.color.getHexString();
  const batch=groups.get(key)||[];batch.push(m);groups.set(key,batch);
}
for(const batch of groups.values()){
  const instance=new T.InstancedMesh(box,batch[0].material,batch.length);
  batch.forEach((m,i)=>{m.updateMatrix();instance.setMatrixAt(i,m.matrix);scene.remove(m)});
  scene.add(instance);
}
const car=buildCar({car:'rossini-scarlatta',paint:0x9b161f,quality:'phone',cabin:'full',doorMirror:true,contactShadow:true});
const door=addCarDoor(car,'rossini-scarlatta','butterfly','phone')!;
car.position.set(-1.47,0,0);car.rotation.y=Math.PI;scene.add(car);
const actor=realDriver({...castPerson('chad'),quality:'high',lod:0},'ultra'),model=actor.group;
model.userData.directed=true;scene.add(model);
const bones=(model.getObjectByName('Tailoring') as T.SkinnedMesh).skeleton.bones;
const map=document.createElement('canvas');map.width=map.height=96;
const brush=map.getContext('2d')!,soft=brush.createRadialGradient(48,48,0,48,48,48);
soft.addColorStop(0,'rgba(23,18,32,1)');soft.addColorStop(.47,'rgba(23,18,32,.51)');
soft.addColorStop(1,'rgba(23,18,32,0)');brush.fillStyle=soft;brush.fillRect(0,0,96,96);
const stamp=new T.CanvasTexture(map);stamp.colorSpace=T.SRGBColorSpace;
function spot(w:number,l:number,a:number){
  const shadow=new T.Mesh(new T.PlaneGeometry(w,l),
    new T.MeshBasicMaterial({map:stamp,transparent:true,opacity:a,depthWrite:false,toneMapped:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=-.002;scene.add(shadow);return shadow;
}
const shade=spot(1.4,1.72,.36);
const shoes=['footL','footR'].map(name=>({bone:model.getObjectByName(name)!,shadow:spot(.27,.52,.76)}));
const shoe=new T.Vector3();
let t=0,tick=0;
actor.setExpression('smirk');actor.play('sit');
model.position.set(-1.095,-.415,-.11);model.userData.floor=-.415;actor.update(.25);
function exit(){
  const seated=1-f(.8,1.41),roll=f(.69,1.1)*(1-f(1.2,1.82));
  bones[B.chest].rotateX(-.18*seated+.27*roll);
  bones[B.neck].rotateX(.19*seated+.19*roll);
  bones[B.head].rotateX(.23*roll);
  for(const side of [1,-1]){
    const leg=side>0?B.thighL:B.thighR;
    const weight=1-f(side>0?1:1.14,side>0?1.41:1.49);
    bones[leg].rotateX(-.75*weight);
    bones[leg+1].rotateX(-.11*weight);
    bones[leg+2].rotateX(.47*weight);
    bones[side>0?B.armL:B.armR].rotateX(-.65*seated);
  }
}
const f=(a:number,b:number)=>T.MathUtils.smoothstep(t,a,b);
exit();
function step(){
  t=++tick/60;
  door.set(f(.11,1.07)*(1-f(2.92,3.95)));
  const pace=(1.31*f(4.18,4.85)*(1-f(10.56,11.48))+
    (1.36*f(17.42,18.1)+1.35*f(18.48,19.81)+1.46*f(21.51,22.54))*(1-f(25.68,27.31)));
  if(t<=1.38){
    // Finish the weight transfer before the seated rig yields to the walk.
    // The old path still had 488 mm to travel when it changed ownership.
    model.position.x=-1.095+.607*f(.85,1.38)+.488*f(1.02,1.38);
    model.userData.floor=model.position.y=-.415+.415*f(1,1.38);
    model.rotation.y=1.54*f(.74,1.36);
  }else{
    model.position.x=0;model.position.y=0;model.userData.floor=0;
    model.rotation.y=1.54*(1-f(2.55,3.56));model.position.z+=pace/60;
    actor.play(pace?'walk':t>12.5&&t<16.32?'talk':'idle');
  }
  if(tick===12.5*60)actor.say("Look at that sunset.",1.46);
  if(tick===14.5*60)actor.say("Let's go for a drive.",1.65);
  actor.update(1/60);
  if(t<2)exit();
  gesture(bones,'button',t-3.03);
  gesture(bones,'greet',t-9.56);
  gesture(bones,'nod',t-11.91);
  gesture(bones,'watch',t-27.54);
}
Object.assign(window,{__sequence:(i:number)=>{
  while(tick<Math.round(i*60/20))step();
  model.updateMatrixWorld(true);
  const z=model.position.z;
  shade.position.z=z;shade.position.x=model.position.x;
  for(const {bone,shadow} of shoes){
    shoe.set(0,-.088,.056).applyMatrix4(bone.matrixWorld);
    const ground=T.MathUtils.clamp(shoe.y*3.8,0,1);
    shadow.material.opacity=.76*(1-ground)**2;shadow.scale.set(1+ground,1+.7*ground,1);shadow.position.set(shoe.x,-.001,shoe.z);
  }
  function frame(angle:number,d:number,y:number,h:number,x=0){
    camera.position.set(x+Math.sin(angle)*d,y,z+Math.cos(angle)*d);camera.lookAt(x,h,z);
  }
  car.visible=t<4.71;
  if(t<3.08)frame(1.33+.45*f(.03,2.81),6.83-.59*f(1.08,2.9),1.11,.97+.03*f(1.63,2.65),-1.28+.77*f(.91,2.96));
  else if(t<4.71)frame(.17,2.63,1.46,1.376);
  else if(t<9.3)frame(1.12-.71*f(4.7,9.33),5.07,1.07,.94);
  else if(t<12.37)frame(.23-.35*f(9.3,12.2),2.85,1.72,1.32);
  else if(t<17.49)frame(-.13+.45*f(12.37,17.48),1.44,1.73,1.612);
  else if(t<22.68)frame(.49+.94*f(17.5,22.86),5.11,.8,.945);
  else if(t<27.54)frame(.98-.88*f(22.67,27.74),5.55,.86,.97);
  else frame(.26-.11*f(27.53,30),2.65,1.67,1.396);
  renderer.render(scene,camera);
  return renderer.domElement.toDataURL('image/jpeg',.96).split(',')[1];
}});
