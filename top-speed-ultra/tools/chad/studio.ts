// The cast selector's own Chad, geometry and fully painted face atlas.
import * as THREE from 'three';
import {inkStudy} from './ink';
import {terraceBackdrop} from './terrace';
import {faceInk} from './faceInk';
import {clothInk} from './clothInk';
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
const cover=capture&&args.has('cover');
const whole=!capture||args.has('body');
const canvas=document.querySelector('canvas')!, stats=document.querySelector('small')!;
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:capture});
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
const scene=new THREE.Scene(), rig=new THREE.Group();
scene.background=new THREE.Color(0xc9ccd2);
const studio=new THREE.Group(),terrace=new THREE.Group();
scene.add(rig,studio,terrace);
studio.add(new THREE.HemisphereLight(0xf4f6ff,0x716875,1.35));
for(const [color,power,x,y,z] of [[0xfff2e4,2.1,1.5,3,3],[0xe4efff,1.15,-2.5,2,-2.5],[0xffffff,.56,-3,.6,1]]){
  const lamp=new THREE.DirectionalLight(color,power); lamp.position.set(x,y,z); studio.add(lamp);
}
// Review lighting only. Keep the lamps fixed in space as the user turns
// the head, so they reveal the silhouette from the back and sides too.
const facePage=!!document.querySelector('main[data-face]');
let sunset=facePage,pen=false,night=false;
// A travelling pool of light for inspecting the dark hair against the sky.
// The lamp moves in world space. Neither the camera nor the model tracks it.
const street=new THREE.Group(),nightSky=new THREE.Color(0x222d47);
const windowLight=new THREE.DirectionalLight(0xffd5a9,1.6);
let phase=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function sweep(){
  const turn=Math.sin(phase);
  windowLight.position.set(-.62+turn*2.6,1.46-.45*turn,1.69);
  windowLight.intensity=1.55+.42*Math.cos(phase);
}
if(facePage){
  street.visible=false;
  scene.add(street);
  street.add(new THREE.HemisphereLight(0xa9bcff,0xe8a8a3,.66),windowLight);
  for(const [tone,level,x,y,z] of [[0xff984d,7.9,-1.9,.84,-2.1],[0x92b7ff,4.35,2,1.1,-1.35],[0xcddeff,.91,.5,2.1,-.25]]){
    const edge=new THREE.DirectionalLight(tone,level);
    edge.position.set(x,y,z);
    street.add(edge);
  }
  sweep();
}
let ink:ReturnType<typeof inkStudy>|undefined;
function portraitRender(useInk:boolean){
  if(useInk)return (ink??=inkStudy(renderer,cover))(scene,camera);
  renderer.render(scene,camera);
  return renderer.info.render;
}
let backdrop:THREE.CanvasTexture|undefined;
const headTilt=new THREE.Euler(.021,.008,.034);
function lightPortrait(on:boolean){
  if(on===terrace.visible)return;
  if(on&&!backdrop){
    terrace.add(new THREE.HemisphereLight(0xbcc6ff,0x8c758f,cover?.69:.87));
    for(const [color,power,x,y,z] of [
      [0xffd6c7,1.91,.62,1.05,2.4], // bounced warmth from the terrace
      [0xffa441,5.8,-1.16,.36,-2.58], // setting sun behind his right temple
      [0xa4baff,2.45,1.25,1.7,-2.5], // sky
      [0xffd5ad,.42,-1.8,-.45,1.5],
      [0xe2d8ff,.56,-.74,2.65,-.84],
    ]){
      const lamp=new THREE.DirectionalLight(color,power);
      lamp.position.set(x,y,z);
      if(cover){
        if(color===0xffd6c7){
          lamp.position.set(.04,3.1,2.45);
          lamp.color.setHex(0xffdcc9);
          lamp.intensity=1.68;
        }
        // The sunset casts a second shadow so the backlight cannot
        // shine through overlapping waves on the front of the head.
        if(color===0xffa441){lamp.position.set(-2.14,2.19,-2.21);lamp.intensity=11.2}
        if(color===0xffd6c7||color===0xffa441){
          lamp.target.position.set(0,1.64,0);
          terrace.add(lamp.target);
          lamp.castShadow=true;
          lamp.shadow.mapSize.set(2048,2048);
          Object.assign(lamp.shadow.camera,{left:-.43,right:.43,top:.43,bottom:-.43,near:2.1,far:4.6});
          lamp.shadow.camera.updateProjectionMatrix();
          lamp.shadow.bias=-.00019;
          lamp.shadow.normalBias=.00076;
          lamp.shadow.radius=color===0xffd6c7?4.5:4;
        }
        if(color===0xa4baff){lamp.position.set(2.2,1.36,-1.42);lamp.intensity=1.52}
        if(color===0xffd5ad){lamp.position.set(1.8,-.4,1.9);lamp.intensity=.56}
      }
      terrace.add(lamp);
    }
    const strip=document.createElement('canvas');
    strip.width=1;strip.height=512;
    const ctx=strip.getContext('2d')!,g=ctx.createLinearGradient(0,0,0,512);
    g.addColorStop(0,'#20294a');g.addColorStop(.17,'#706788');g.addColorStop(.34,'#e29766');
    g.addColorStop(.43,'#844e62');g.addColorStop(.84,'#131d36');
    ctx.fillStyle=g;ctx.fillRect(0,0,1,512);
    backdrop=new THREE.CanvasTexture(cover?terraceBackdrop():strip);backdrop.colorSpace=THREE.SRGBColorSpace;
    if(cover){
      clothInk(model);
      faceInk(model);
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=THREE.PCFShadowMap;
      model.traverse(obj=>{
        if(obj instanceof THREE.Mesh){
          obj.castShadow=true;obj.receiveShadow=true;
          if(obj.name==='Lenses')reflectHorizon(obj.material,backdrop!);
        }
      });
    }
  }
  studio.visible=!on;terrace.visible=on;
  scene.background=on?backdrop!:new THREE.Color(args.has('portrait')?0xcac8d0:0xc9ccd2);
}
// The same painted sky in both lenses. Use each curved surface's actual
// reflection vector so the light rolls off toward the edge of the frame.
function reflectHorizon(material:THREE.MeshStandardMaterial,sky:THREE.Texture){
  material.roughness=.54;
  material.onBeforeCompile=shader=>{
    shader.uniforms.sky={value:sky};
    shader.fragmentShader='uniform sampler2D sky;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 ray=reflect(-normalize(vViewPosition),normal);
      vec2 uv=vec2(.52-.67*ray.x,.78+.23*ray.y);
      vec3 reflection=texture2D(sky,clamp(uv,vec2(.01),vec2(.99)),.8).rgb;
      outgoingLight=.31*outgoingLight+.061*reflection;
      #include <opaque_fragment>
    `);
  };
}
terrace.visible=false;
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
  const evening=facePage&&sunset&&headOnly&&!original;
  if(facePage){
    const underLamp=night&&headOnly&&!original;
    lightPortrait(evening);
    street.visible=underLamp;
    studio.visible=!evening&&!underLamp;
    if(underLamp)scene.background=nightSky;
    else if(scene.background===nightSky)scene.background=new THREE.Color(0xc9ccd2);
  }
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
  camera.lookAt(look);
  // Keep the portrait lean separate from the actor's animation.
  const skull=facePage&&headOnly&&!original?model.getObjectByName('head'):null;
  const pose=skull?.quaternion.clone();
  if(skull)skull.rotation.copy(headTilt);
  const stats=portraitRender(evening&&pen);
  if(skull&&pose)skull.quaternion.copy(pose);
  // The orthographic background quad belongs to the page, not the model.
  return {mode,level,angle,tilt,at:look.toArray(),distance,cameraHeight:camera.position.y,width:w,height:h,
    triangles:stats.triangles-(evening?2:0),calls:stats.calls};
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
      const sculptLight=args.has('sculpt-light');
      const inspection=sculptLight||args.has('level-camera');
      camera.fov=inspection?10:15;
      // Portrait camera keeps a long focal length. Directional lights and
      // environment are shared across all angles, including the bare eyes.
      const skull=model.getObjectByName('head')!;
      scene.background=new THREE.Color(0xcac8d0);
      const fill=new THREE.DirectionalLight(0xffddc0,.34);
      fill.position.set(0,-1.8,3.5);studio.add(fill);
      const rim=new THREE.DirectionalLight(0xddecff,2.08);
      rim.position.set(2,2,-3);studio.add(rim);
      const bounce=new THREE.HemisphereLight(0xf9f3ed,0x92838a,.42);studio.add(bounce);
      // Optional modelling light for the fixed-angle stills. The normal
      // comparison, touch viewer and turn keep the earlier lighting rig.
      if(sculptLight){
        studio.clear();
        renderer.shadowMap.enabled=true;
        renderer.shadowMap.type=THREE.PCFShadowMap;
        model.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=o.receiveShadow=true});
        studio.add(new THREE.HemisphereLight(0xe3ecff,0xb69687,.84));
        const lamp=(color:number,power:number,x:number,y:number,z:number,shadow=false)=>{
          const source=new THREE.DirectionalLight(color,power);
          source.position.set(x,1.72+y,z);source.target.position.set(0,1.72,0);
          studio.add(source,source.target);
          if(!shadow)return;
          source.castShadow=true;
          Object.assign(source.shadow.camera,{left:-.26,right:.26,top:.26,bottom:-.26,near:1,far:6});
          source.shadow.camera.updateProjectionMatrix();
          source.shadow.mapSize.set(384,384);
          source.shadow.radius=3.53;
          source.shadow.bias=-.00023;source.shadow.normalBias=.00127;
        };
        lamp(0xffe8db,1.61,2.31,1.92,2.81,true);
        lamp(0xffeee3,1.02,1.8,2.34,2.78);
        lamp(0xffdcbb,3.29,-2.21,1.35,-2.72,true);
        lamp(0xbacfff,1.73,1.82,2.52,-2.01);
        lamp(0xcddaff,.48,-.62,.56,2.1);
      }
      type Motion={blink:number;gaze:[number,number];pitch:number;yaw:number;roll:number};
      Object.assign(window,{__portrait:(angle:number,shades:boolean,name:typeof MOODS[number],close:boolean,evening=false,drawInk=false,motion?:Motion)=>{
        lightPortrait(evening);
        const rooftop=!inspection&&name==='smirk'&&Math.abs(angle)<.2;
        const h=sculptLight?1440:cover?1800:inspection?720:rooftop?1350:close?800:1024,w=sculptLight?1200:cover?1200:inspection?600:rooftop?900:close?700:820;
        renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
        glasses=shades;lenses();
        // Once the camera has passed beyond a comfortable eye turn, let
        // him look ahead. A true profile should show a resting cornea.
        const focus=1-THREE.MathUtils.smoothstep(Math.abs(angle),.47,1.53);
        const eyeTurn=THREE.MathUtils.clamp(-angle*1.94,-1,1)*focus;
        expression!.pose(name,'rest',0,motion?.blink??0,motion?.gaze??[eyeTurn,cover?-.122:.035]);
        rig.rotation.y=angle+.09;skull.rotation.set(.036,-.09,.012);
        look.set(.019*Math.sin(angle),close?1.748:1.661,.008);
        camera.position.set(0,look.y+.039,close?1.235:1.905);
        if(rooftop){
          skull.rotation.set(.026,-.01,.026);
          rig.rotation.y=.012;
          look.set(0,1.63,.008);camera.position.set(0,1.704,2.2);
          if(evening){
            skull.rotation.copy(headTilt);
            look.set(.005,1.601,.008);camera.position.set(.005,1.675,2.2);
          }
        }
        if(cover){
          // A single pivot near the base of the neck distributes the lean
          // across the jacket, collar and head. World lighting stays fixed.
          const lean=.143,base=1.592;
          rig.rotation.set(-.293,-.173,lean,'ZXY');
          rig.position.set(0,-base,0).applyQuaternion(rig.quaternion);
          rig.position.y+=base;
          model.getObjectByName('neck')!.rotation.x=.413;
          skull.rotation.set(-.070,.131,.042);
          look.set(-.020,1.5965,.008);camera.position.set(-.020,1.647,2.221);
        }
        if(inspection){
          // Let the head lead the shoulders slightly in the moving study.
          // The same viewing angle, lens and pivot still apply to both.
          skull.rotation.set(motion?.pitch??0,motion?.yaw??0,motion?.roll??0);
          rig.rotation.y=angle-(motion?.yaw??0);
          look.set(0,1.728,.01);camera.position.set(0,1.755,2.05);
        }
        camera.lookAt(look);portraitRender(drawInk);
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
  if(expression && level==='ultra' && facePage){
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
      if(facePage){
        button('Sunset',sunset,()=>{night=false;sunset=!sunset;pen=false});
        button('Night',night,()=>{night=!night;sunset=pen=false;phase=0;sweep()});
        button('Ink',pen,()=>{night=false;pen=!pen;if(pen)sunset=true});
      }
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
    const moving=street.visible&&!reduced.matches;
    if(moving){phase+=dt*1.09;sweep()}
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
    }else if(spin||moving||maps!==next)repaint();
    maps=next;
    last=t;requestAnimationFrame(tick);
  };
  Object.assign(window,{__turntable:true});
  ui();repaint();window.onresize=repaint;requestAnimationFrame(tick);
}
begin().catch(e=>{stats.textContent=String(e);console.error(e)});
