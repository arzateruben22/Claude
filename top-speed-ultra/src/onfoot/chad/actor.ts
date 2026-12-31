import * as T from 'three';
import {Animator} from '../people/anim';
import {B} from '../people/body';
import type {Person} from '../people/person';
import type {PersonOptions} from '../people/params';
import {chadBody} from './body';
import {followThrough} from './follow';
import {ChadStride} from './stride';
import {frame} from './frame';
import {attachFace,MOODS,type Mood,type Viseme} from './face';
import type {Level} from './mesh';
export {preflight} from './maps';

function shape(c:string):Viseme{
  if('bmp'.includes(c))return 'mbp';
  if('fv'.includes(c))return 'fv';
  if('kgq'.includes(c))return 'kg';
  if('tdn'.includes(c))return 'dt';
  if('sz'.includes(c))return 's';
  if('cj'.includes(c))return 'ch';
  if(c==='l')return 'l';
  if('ou'.includes(c))return c==='u'?'oo':'oh';
  if('aeiy'.includes(c))return c==='a'?'ah':'ee';
  return c==='h'?'th':'rest';
}
export function realDriver(o:PersonOptions,near:'ultra'|'retro'):Person{
  const group=new T.Group(),rig=frame(),anim=new Animator(rig,o.body,o.seed);
  group.name=o.name??'Chad';group.userData.realChad=true;
  anim.hinge=true;
  const stride=new ChadStride();
  anim.driverStride=stride;
  let follow:ReturnType<typeof followThrough>|null=null;
  anim.stance={hang:5.4,fwd:-1.6,bend:3.4,knees:.86,sit:28};
  let figure:T.Group|null=null,bones:T.Bone[]=[],rest:T.Vector3[]=[];
  let face:ReturnType<typeof attachFace>|null=null;
  let mood:Mood='calm',lod=-1,tris=0,calls=0,t=0,blinkIn=2.4;
  let vowels:Viseme[]=[],duration=0,elapsed=0;
  const buildMs:Record<string,number>={};
  function release(){
    face?.dispose();face=null;follow=null;
    if(!figure)return;
    group.remove(figure);
    figure.traverse(v=>{
      if(v instanceof T.SkinnedMesh)v.skeleton.dispose();
      if(v instanceof T.Mesh){
        v.geometry.dispose();
        for(const m of Array.isArray(v.material)?v.material:[v.material])m.dispose();
      }
    });
    figure=null;
  }
  function point(out:T.Vector3,y:number,z:number){
    const b=bones[B.head];b.updateWorldMatrix(true,false);
    return out.set(0,y,z).applyMatrix4(b.matrixWorld);
  }
  const person:Person={
    group,options:o,rig,
    setExpression(name,w=1){mood=w>.05&&MOODS.some(m=>m===name)?name as Mood:'calm'},
    say(line,seconds){vowels=Array.from(line.toLowerCase(),shape);elapsed=0;duration=Math.max(0,seconds)},
    lookAt(v){anim.lookTarget=v?.clone()??null},
    play(name){anim.play(name)},
    rising(){return anim.transit===2},
    seated(){return anim.transit?1:anim.seated},
    dance(x,h,a){anim.dance(bones,rest,group.rotation.y,x,h,a)},
    update(dt){
      t+=dt;elapsed+=dt;blinkIn-=dt;
      if(blinkIn<-.156)blinkIn=3.08+.85*Math.sin(1.31*t);
      anim.update(dt,bones,rest,out=>bones[B.head].getWorldPosition(out),group);
      const talk=elapsed<duration&&vowels.length>0;
      anim.talkAmount+=((talk?1:0)-anim.talkAmount)*Math.min(1,dt*4);
      if(!face)return;
      const a=talk?elapsed*vowels.length/duration:0;
      const blink=blinkIn>0?0:Math.sin(-blinkIn*Math.PI/.156);
      face.pose(mood,talk?vowels[Math.floor(a)]:'rest',talk?.4+.48*Math.sin((a%1)*Math.PI):0,blink);
      follow?.(dt,stride);
    },
    eyes(out=new T.Vector3()){return point(out,.0575,.108)},
    mouth(out=new T.Vector3()){return point(out,-.008,.121)},
    setLod(n){
      if(lod===n)return;
      const level:Level=n===0?near:n===1?'mid':'far';
      const start=performance.now(),next=chadBody(level);
      const body=next.getObjectByName('Tailoring') as T.SkinnedMesh;
      const joints=body.skeleton.bones,initial=joints.map(v=>v.position.clone());
      const controls=n!==2?attachFace(next):null;
      if(figure)for(let k=0;k<joints.length;k++){
        joints[k].quaternion.copy(bones[k].quaternion);joints[k].position.copy(bones[k].position);
      }
      release();
      bones=joints;rest=initial;figure=next;group.add(next);
      if(controls)follow=followThrough(next);
      lod=n;face=controls;tris=calls=0;
      next.traverse(obj=>{if(obj instanceof T.Mesh){calls++;tris+=obj.geometry.index.count/3}});
      buildMs[level]=performance.now()-start;
    },
    stats(){return {lod,tris,calls,buildMs}},
    dispose:release
  };
  person.setLod(o.lod??1);
  person.update(0);
  return person;
}
