// The cast selector's own Chad, geometry and fully painted face atlas.
import * as THREE from 'three';
import {buildPerson,type Person} from '../../src/onfoot/people';
import {armPose} from '../../src/onfoot/lot57/npcs';
import {gesture} from '../../src/onfoot/chad/gesture';
import {IDS,LOOKS,defaults,change,type Outfit} from '../../src/ultra/wardrobe/outfits';
import {castPerson} from '../../src/onfoot/cast';
import {keepFaces,facesReady} from '../../src/onfoot/blocky';
// esbuild links the new model only on a candidate build.
import {chadHead} from '../../src/onfoot/chad/head';
import {chadBody} from '../../src/onfoot/chad/body';
import {realDriver} from '../../src/onfoot/chad/actor';
import {MOODS,VISEMES,attachFace} from '../../src/onfoot/chad/face';
const hasHead=typeof chadHead==='function';
type Level='ultra'|'retro'|'mid'|'far';
type Mode='original'|'candidate';
const args=new URLSearchParams(location.search), capture=args.has('capture');
const whole=!capture||args.has('body');
const canvas=document.querySelector('canvas')!, stats=document.querySelector('small')!;
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:capture});
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
const scene=new THREE.Scene(), rig=new THREE.Group();
scene.background=new THREE.Color(0xc9ccd2);
scene.add(rig,new THREE.HemisphereLight(0xf4f6ff,0x716875,1.35));
for(const [color,power,x,y,z] of [[0xfff2e4,2.1,1.5,3,3],[0xe4efff,1.15,-2.5,2,-2.5],[0xffffff,.56,-3,.6,1]]){
  const lamp=new THREE.DirectionalLight(color,power); lamp.position.set(x,y,z); scene.add(lamp);
}
const camera=new THREE.PerspectiveCamera(24,1,.026,30);
let model:THREE.Group, actor:Person|undefined;
let mode:Mode=hasHead?'candidate':'original',level:Level='ultra',head=mode==='candidate'&&!whole;
let yaw=0, pitch=0, spin=false;
const focus=new THREE.Vector3(), look=new THREE.Vector3();
const track=new THREE.Group();
rig.add(track);
let action='idle',time=0,pace=0;
let outfit:Outfit|null=null;
let expression:ReturnType<typeof attachFace>|null=null,glasses=true;
let mood=0,vowel=0;
function lenses(){
  for(const part of ['Acetate','Lenses']){
    const mesh=model.getObjectByName(part);
    if(mesh)mesh.visible=glasses;
  }
}
const qArm=new THREE.Quaternion(),axis=new THREE.Vector3();
const status=window as Window&{__chadMaps?:number};
keepFaces(['chad']);
async function load(next:Mode,q:Level){
  if(model){
    expression?.dispose();expression=null;glasses=true;mood=0;vowel=0;
    track.remove(model);
    if(actor)actor.dispose();
    else model.traverse(o=>{
      if(o instanceof THREE.Mesh){
        o.geometry.dispose();
        for(const m of Array.isArray(o.material)?o.material:[o.material]) m.dispose();
      }
    });
  }
  actor=undefined; mode=next; level=q;action="idle";time=pace=0;track.position.set(0,0,0);
  if(next==='candidate'){
    if(!hasHead)throw Error('Candidate unavailable');
    if(whole&&(!capture||args.has('walk')||args.has('wardrobe')||args.has('chest'))){
      actor=realDriver({...castPerson('chad'),quality:'phone',lod:q==='far'?2:q==='mid'?1:0,
        wardrobe:outfit?change(defaults(),outfit,'classic'):undefined,wardrobePreview:!!outfit},q==='ultra'?'ultra':'retro');
      model=actor.group;
      model.userData.directed=true;
      if(q!=='far')expression=attachFace(model);
    }else model=whole?chadBody(q):chadHead(q);
  } else {
    actor=buildPerson({...castPerson('chad'),quality:'phone',lod:q==='far'?2:q==='mid'?1:0});
    actor.play('idle');
    await facesReady();
    actor.update(0);
    model=actor.group;
    model.traverse(o=>{
      if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])
        if(m.alphaToCoverage){m.alphaToCoverage=false;m.needsUpdate=true}
    });
  }
  track.add(model);
  rig.rotation.y=0;
  rig.updateMatrixWorld(true);
  // The original neutral stance leans to his right. Locate the physical
  // centre of the skull once, then orbit that fixed point for all angles.
  if(actor&&mode==='original'){
    const bounds=new THREE.Box3(), pt=new THREE.Vector3();
    model.traverseVisible(m=>{
      if(!(m instanceof THREE.SkinnedMesh))return;
      const bone=m.skeleton.bones.findIndex(b=>b.name==='head');
      if(bone<0)return;
      const skin=m.geometry.getAttribute('skinIndex');
      for(let i=0;i<skin.count;i++)if(skin.getX(i)===bone)
        bounds.expandByPoint(m.getVertexPosition(i,pt).applyMatrix4(m.matrixWorld));
    });
    if(bounds.isEmpty())throw Error('No geometry assigned to head');
    bounds.getCenter(focus); focus.y=bounds.max.y-.2;
  }else focus.set(0,whole?1.759:.1215,whole?.019:0);
}
function draw(w:number,h:number,headOnly:boolean,angle:number,tilt:number){
  const original=mode==='original';
  if(!headOnly&&!original&&!whole)throw Error('A head-only candidate cannot be captured as a body.');
  if(canvas.width!==w||canvas.height!==h) renderer.setSize(w,h,false);
  camera.aspect=w/h;camera.updateProjectionMatrix();
  rig.rotation.y=angle;
  const scale=(original||args.has('match'))?.4:.243;
  if(headOnly&&actor&&mode==='candidate'){
    rig.updateMatrixWorld(true);
    actor.eyes(look);
    const b=model.getObjectByName('head')!;
    look.set(0,.069,.027).applyMatrix4(b.matrixWorld);
  }else if(headOnly)look.copy(focus).applyAxisAngle(axis.set(0,1,0),angle);
  else {
    look.set(0,.94,0);
    // As the hips descend, the seated toes reach towards the lens.
    // Follow the physical drop so the camera eases back up on standing.
    // Keep the fixed measurement cameras and the walking lens unchanged.
    if(!capture&&!original&&actor?.seated?.()){
      const height=model.getObjectByName('hips')!.getWorldPosition(focus).y;
      look.y-=.19*(1-THREE.MathUtils.smoothstep(height,.59,.88));
    }
  }
  const distance=headOnly?scale*3.36*Math.max(1,.84/camera.aspect):5.07*Math.max(1,.52/camera.aspect);
  // Keep the original measurement camera available for A/B comparisons.
  // The portable page opens at a standing observer's chest height instead
  // of looking up at the jaw. Vertical drag now works on the whole figure.
  const chest=!capture||args.has('chest');
  const elev=headOnly?tilt:chest?Math.asin((1.42-look.y)/distance)+tilt:.043;
  camera.position.set(look.x,look.y+distance*Math.sin(elev),look.z+distance*Math.cos(elev));
  camera.lookAt(look);renderer.render(scene,camera);
  return {mode,level,angle,tilt,at:look.toArray(),distance,cameraHeight:camera.position.y,width:w,height:h,
    triangles:renderer.info.render.triangles,calls:renderer.info.render.calls};
}
async function begin(){
  await load(mode,(args.get('level')??'ultra') as Level);
  if(capture){
    if(mode==='candidate')draw(480,560,true,0,0);
    if(args.has('wardrobe')&&actor){
      Object.assign(window,{__looks:IDS,__fit:async (id:Outfit,q:Level)=>{
        if(!IDS.includes(id))throw Error('Unknown outfit');
        outfit=id;
        await load('candidate',q);
        while(status.__chadMaps)await new Promise(r=>setTimeout(r,20));
        const count=draw(320,512,false,.31,0);
        return {count,png:canvas.toDataURL().split(',')[1]};
      }});
      return;
    }
    if(args.has('walk')&&actor){
      const dst=document.createElement('canvas');
      const quarter=args.has('quarter'),w=quarter?408:460,h=quarter?608:680;
      dst.width=2*w;dst.height=h;
      const ctx=dst.getContext('2d')!;
      // A neutral sweep with contact shadows that stay under the moving
      // soles. Both cameras see the same simulation tick and lighting.
      const floor=new THREE.Mesh(new THREE.PlaneGeometry(32,32),new THREE.MeshBasicMaterial({color:0xc9ccd2,toneMapped:false}));
      floor.rotation.x=-Math.PI/2;floor.position.y=-.004;rig.add(floor);
      const map=document.createElement('canvas');
      map.width=map.height=96;
      const brush=map.getContext('2d')!,soft=brush.createRadialGradient(48,48,0,48,48,48);
      soft.addColorStop(0,'rgba(24,23,38,1)');soft.addColorStop(.42,'rgba(24,23,38,.51)');
      soft.addColorStop(1,'rgba(24,23,38,0)');brush.fillStyle=soft;brush.fillRect(0,0,96,96);
      const stamp=new THREE.CanvasTexture(map);stamp.colorSpace=THREE.SRGBColorSpace;
      const spot=(width:number,length:number,opacity:number)=>{
        const shadow=new THREE.Mesh(new THREE.PlaneGeometry(width,length),
          new THREE.MeshBasicMaterial({map:stamp,transparent:true,opacity,depthWrite:false,toneMapped:false}));
        shadow.rotation.x=-Math.PI/2;shadow.position.y=-.002;rig.add(shadow);return shadow;
      };
      spot(1.23,1.85,.15);
      const shoes=['footL','footR'].map(name=>({bone:model.getObjectByName(name)!,shadow:spot(.26,.49,.3)}));
      const shoe=new THREE.Vector3();
      const ease=(t:number,d:number)=>THREE.MathUtils.smoothstep(time,t,t+d);
      actor.setExpression('smirk');
      Object.assign(window,{__walk:(ticks=2)=>{
        for(let i=0;i<ticks;i++){
          time+=1/60;
          const pace=(1.3*ease(.35,.53)+1.4*ease(3.72,.71)+1.4*ease(6.67,.85))*(1-ease(9.78,1.16));
          actor!.play(pace?'walk':'idle');model.position.z+=pace/60;
          track.position.z=-model.position.z;
          actor!.update(1/60);
        }
        rig.rotation.y=0;rig.updateMatrixWorld(true);
        for(const {bone,shadow} of shoes){
          shoe.set(0,-.088,.056).applyMatrix4(bone.matrixWorld);
          const ground=THREE.MathUtils.clamp(shoe.y*3.8,0,1);
          shadow.material.opacity=.44*(1-ground)**2;
          shadow.scale.set(1+ground,1+.7*ground,1);shadow.position.set(shoe.x,-.001,shoe.z);
        }
        draw(w,h,false,quarter?-.7:0,0);ctx.drawImage(canvas,0,0);
        draw(w,h,false,Math.PI/2,0);ctx.drawImage(canvas,w,0);
        return dst.toDataURL('image/jpeg',.94).split(',')[1];
      }});
    }
    if(args.has('portrait')){
      expression=attachFace(model);
      camera.fov=15;
      // Portrait camera keeps a long focal length. Directional lights and
      // environment are shared across all angles, including the bare eyes.
      const skull=model.getObjectByName('head')!;
      scene.background=new THREE.Color(0xcac8d0);
      const fill=new THREE.DirectionalLight(0xffddc0,.34);
      fill.position.set(0,-1.8,3.5);scene.add(fill);
      const rim=new THREE.DirectionalLight(0xddecff,2.08);
      rim.position.set(2,2,-3);scene.add(rim);
      const bounce=new THREE.HemisphereLight(0xf9f3ed,0x92838a,.42);scene.add(bounce);
      Object.assign(window,{__portrait:(angle:number,shades:boolean,name:typeof MOODS[number],close:boolean)=>{
        const rooftop=name==='smirk'&&Math.abs(angle)<.2;
        const h=rooftop?1350:close?800:1024,w=rooftop?900:close?700:820;
        renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
        glasses=shades;lenses();
        expression!.pose(name,'rest',0,0,[Math.max(-1,Math.min(1,-angle*1.3)),.035]);
        rig.rotation.y=angle+.09;skull.rotation.set(.036,-.09,.012);
        look.set(.019*Math.sin(angle),close?1.748:1.661,.008);
        camera.position.set(0,look.y+.039,close?1.235:1.905);
        if(rooftop){
          skull.rotation.set(.092,-.01,.148);
          rig.rotation.y=.012;
          look.set(0,1.63,.008);camera.position.set(0,1.704,2.2);
        }
        camera.lookAt(look);renderer.render(scene,camera);
        return canvas.toDataURL('image/png').split(',')[1];
      }});
    }
    Object.assign(window,{__chad:{mode,frame:(w:number,h:number,head:boolean,yaw:number,pitch:number)=>{
      const info=draw(w,h,head,yaw,pitch);
      return {info,png:canvas.toDataURL('image/png').split(',')[1]};
    }}});
    return;
  }
  // The optional close-up starts with the same quiet expression as
  // the reference portraits. Preserve the full-body viewer defaults.
  if(expression && level==='ultra' && document.querySelector('main[data-face]')){
    head=true;glasses=false;lenses();
    mood=MOODS.indexOf('smirk');expression.pose(MOODS[mood]);
  }
  const controls=document.getElementById('tools')!;
  const repaint=()=>{
    const d=Math.min(2,devicePixelRatio);
    const m=draw(Math.round(canvas.clientWidth*d),Math.round(canvas.clientHeight*d),head,yaw,pitch);
    stats.textContent=(mode==='original'?'Original':'Chad study')+' · '+m.triangles.toLocaleString()+' triangles';
  };
  function button(text:string,on:boolean,action:()=>void|Promise<void>){
    const el=document.createElement('button'); el.textContent=text;el.setAttribute('aria-pressed',String(on));
    el.onclick=async()=>{await action();ui();repaint()};controls.appendChild(el);
  }
  function ui(){
    controls.replaceChildren();
    button('Original body',!head&&mode==='original',async()=>{if(mode!=='original')await load('original','ultra');head=false;pitch=0});
    button('Original head',mode==='original'&&head,async()=>{if(mode!=='original')await load('original','ultra');head=true});
    if(hasHead&&mode==='candidate')button(head?'Full body':'Face',false,()=>{
      head=!head;pitch=0;mood=0;vowel=0;action='idle';time=pace=0;
      if(!head){expression?.pose();lenses()}
    });
    if(hasHead)for(const q of ['ultra','retro','mid','far'] as const)
      button(q[0].toUpperCase()+q.slice(1),mode==='candidate'&&level===q,async()=>{await load('candidate',q);head=false;pitch=0});
    if(!head&&expression&&level==='ultra')button('Glasses',glasses,()=>{glasses=!glasses;lenses()});
    if(head&&expression){
      button(MOODS[mood],false,()=>{mood=(mood+1)%MOODS.length;vowel=0;expression!.pose(MOODS[mood])});
      button('Mouth · '+VISEMES[vowel],false,()=>{vowel=(vowel+1)%VISEMES.length;expression!.pose(MOODS[mood],VISEMES[vowel],vowel?1:0)});
      if(level==='ultra')button('Glasses',glasses,()=>{glasses=!glasses;lenses()});
    }
    if(actor&&!head)for(const item of ['idle','walk','jog','run','wave','talk','sit'])button(item[0].toUpperCase()+item.slice(1),item===action,()=>{
      action=item;time=0;
      if(item==='talk')actor!.say('One more drive. See you out there.',3.5);
    });
    button('Turn',spin,()=>{spin=!spin});
    button('Front',false,()=>{yaw=pitch=0;spin=false});
    if(actor&&!head&&mode==='candidate'){
      const selector=document.createElement('select');
      selector.setAttribute('aria-label','Classic outfit');
      selector.add(new Option('Midnight suit',''));
      for(const id of IDS)selector.add(new Option(LOOKS[id].name,id));
      selector.value=outfit??'';
      selector.onchange=async()=>{
        outfit=selector.value as Outfit||null;
        await load('candidate',level);ui();repaint();
      };
      controls.append(selector);
    }
  }
  let x=0,y=0;
  canvas.onpointerdown=e=>{x=e.clientX;y=e.clientY;spin=false;canvas.setPointerCapture(e.pointerId);ui()};
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return;
    yaw+=(e.clientX-x)*.012;
    pitch=THREE.MathUtils.clamp(pitch+(e.clientY-y)*(head?.008:.0012),head?-.23:-.16,head?1.22:.18);
    x=e.clientX;y=e.clientY; repaint();
  };
  let last=0, maps=-1;
  const tick=(t:number)=>{
    const dt=Math.min(.05,(t-last)/1000);
    const next=status.__chadMaps??0;
    if(spin)yaw+=dt*.72;
    if(actor && !head){
      const goal=action==='walk'?1.28:action==='jog'?2.7:action==='run'?4.1:0;
      // Model the forward input between button taps. Releasing a sprint
      // now leaves him time to complete the planted step before a gesture.
      const before=pace;
      pace+=THREE.MathUtils.clamp(goal-pace,-6.8*dt,8.2*dt);
      if(!pace||goal)time+=dt;
      model.position.z+=(before+pace)*.5*dt;
      track.position.z=-model.position.z;
      actor.play(pace?'walk':action==='talk'?'talk':action==='sit'?'sit':'idle');
      actor.update(dt);
      if(action==='wave'&&time>.25&&time<2.45&&mode==='candidate')
        gesture((model.getObjectByName('Tailoring') as THREE.SkinnedMesh).skeleton.bones,'greet',time-.25);
      if(action==='wave'&&time>.25&&time<2.45&&mode==='original')
        armPose(actor,'R',Math.sin((time-.25)*Math.PI/2.2),22+11*Math.sin(time*6),112,qArm,axis);
      actor.settle?.();
      if((action==='wave'||action==='talk')&&time>4){action='idle';ui()}
      repaint();
    }else if(spin||maps!==next)repaint();
    maps=next;
    last=t;requestAnimationFrame(tick);
  };
  Object.assign(window,{__turntable:true});
  ui();repaint();window.onresize=repaint;requestAnimationFrame(tick);
}
begin().catch(e=>{stats.textContent=String(e);console.error(e)});
