// The solo photo set. Borrow the venue's renderer and parked mesh buffers only
// for the shot. No seat, collision, driver pose or world transform is changed.
import * as T from 'three';
import { BAR_SIGN, BAR_NAME, BAR_LINE, PALETTE } from '../onfoot/venues/sportsbar/brand';
import { buildPerson } from '../onfoot/people';
import { facesReady, lunaReady } from '../onfoot/blocky';
import { castById, castPerson } from '../onfoot/cast';
import { driverPerson, readDriver } from '../onfoot/engine/driver';
import { yourCar, yourCarId } from '../onfoot/engine/lot';
import { buildTrafficCar } from '../preview/traffic';
import { shareImage } from '../ui/runCard';
import { blocking, crewShot, guests, POSE } from './crew-camera';
import type { Visit } from './crew';

function canvasMap(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
  return map;
}

// A cream script board and lit bays in the bar's palette, outside the focus plane.
function frontage(g: CanvasRenderingContext2D) {
  const dusk = g.createLinearGradient(0,0,0,230);
  dusk.addColorStop(0,'#0a1536'); dusk.addColorStop(.68,'#754774'); dusk.addColorStop(1,'#ff8c56');
  g.fillStyle = dusk; g.fillRect(0,0,1536,512);
  g.fillStyle = PALETTE.facade; g.fillRect(0,233,1536,279); g.fillRect(467,130,602,180);
  for (let x=0;x<1536;x+=96) {
    const glow = g.createLinearGradient(0,284,0,490);
    glow.addColorStop(0,'#180e20'); glow.addColorStop(.6,x%5?'#a4492d':'#485495'); glow.addColorStop(1,'#291922');
    g.fillStyle = glow; g.fillRect(x+3,284,90,214);
    g.fillStyle = '#251928'; g.fillRect(x+3,323,90,6);
    g.fillStyle = '#1e161e'; g.fillRect(x+3,449,90,28);
  }
  g.textAlign = 'center'; g.shadowBlur = 12; g.shadowColor = '#ff9655'; g.fillStyle = PALETTE.cream;
  g.font = 'italic 700 58px Georgia,serif'; g.fillText(BAR_SIGN,768,208,535);
  g.font = '700 17px system-ui'; g.fillText(BAR_LINE.toUpperCase(),768,240);
  for(let x=0;x<1536;x+=28) {
    g.beginPath(); g.arc(x,275+19*Math.sin(x*.013)**2,3.8,0,Math.PI*2); g.fill();
  }
}

function stage(v?: Visit) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40,1,.05,90);
  const driver = v?.driver ?? readDriver(new URLSearchParams()), cast = guests(driver.character);
  const hero = v?.car ?? yourCar({x:0,z:0,face:0,row:0,mine:true,ada:false},yourCarId(driver.car),undefined,'phone').group;
  // A shallow draw list avoids deep-cloning the materials, custom paint and
  // Vespera transforms stored in the parked car's userData.
  const playerCar = new T.Group();
  hero.updateWorldMatrix(true,true);
  const inv = hero.matrixWorld.clone().invert();
  hero.traverse(o => {
    if (!(o instanceof T.Mesh) || !o.visible) return;
    const m = new T.Mesh(o.geometry,o.material);
    m.applyMatrix4(inv.clone().multiply(o.matrixWorld)); playerCar.add(m);
  });
  playerCar.rotation.y = Math.PI;
  const plate = canvasMap(1536,512,frontage);
  const soft = canvasMap(96,96,g=>{
    const ramp = g.createRadialGradient(48,48,0,48,48,48);
    ramp.addColorStop(0,'#fff'); ramp.addColorStop(.3,'#ffffff77'); ramp.addColorStop(1,'#ffffff00');
    g.fillStyle=ramp; g.fillRect(0,0,96,96);
  });
  const board = new T.Mesh(new T.PlaneGeometry(27,9),new T.MeshBasicMaterial({map:plate,toneMapped:false}));
  board.position.set(0,4.49,-5);
  const ground = new T.Mesh(new T.PlaneGeometry(50,50), new T.MeshStandardMaterial({color:0x283041,roughness:.58}));
  ground.rotation.x = -Math.PI/2;
  for (const x of [-5.55,-1.85,1.85,5.55]) {
    const stripe = new T.Mesh(new T.PlaneGeometry(.092,5.6),new T.MeshLambertMaterial({color:0x969498}));
    stripe.rotation.x=-Math.PI/2; stripe.position.set(x,.004,-.44); scene.add(stripe);
  }
  const key = new T.DirectionalLight(0xffe6ca,2.6), edge = new T.DirectionalLight(0x90bfff,4);
  key.position.set(5,7,3); edge.position.set(-2,4,-5);
  scene.background = new T.Color(0x09122d);
  scene.add(board,ground,key,edge,new T.HemisphereLight(0xd3e6ff,0x69637a,1.6),playerCar);
  const lights = new T.SpriteMaterial({map:soft,color:0xc3edff,blending:T.AdditiveBlending,transparent:true,depthWrite:false});
  const beam = new T.MeshBasicMaterial({map:soft,color:0xbce5ff,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  function lamps(car:T.Group, z:number) {
    for(const side of [-1,1]) {
      const flare = new T.Sprite(lights);
      flare.position.set(.69*side,.64,-z); flare.scale.set(1.25,.72,1);
      const pool = new T.Mesh(new T.PlaneGeometry(2.8,7),beam);
      pool.rotation.x=-Math.PI/2; pool.position.set(.65*side,.009,-z-2.35);
      car.add(flare,pool);
    }
  }
  lamps(playerCar,2.22);
  const wings = cast.map((guest,i)=>{
    const side = i===0?-1:1, g = buildTrafficCar(guest.car,guest.paint,'phone');
    g.position.set(side*3.7,0,-.4); g.rotation.y=Math.PI-side*.17;
    lamps(g,guest.car==='sedan'?2.48:2.33);
    const hinge = new T.Group();
    hinge.position.set(.92*side,0,-.86);
    const door = new T.Mesh(new T.BoxGeometry(.09,.64,1.24),new T.MeshStandardMaterial({color:guest.paint,roughness:.26}));
    const glass = new T.Mesh(new T.BoxGeometry(.026,.39,1.1),new T.MeshStandardMaterial({color:0x1a2a3c,metalness:.55}));
    const trim = new T.Mesh(new T.BoxGeometry(.1,.035,1.24),new T.MeshBasicMaterial({color:0xbdefff}));
    door.position.set(0,.57,.62); trim.position.set(0,.89,.62);
    glass.position.set(-.045*side,1.085,.68); glass.rotation.z=side*.18;
    hinge.add(door,trim,glass); g.add(hinge); scene.add(g);
    return {hinge,side};
  });
  const people = [castPerson(cast[0].id),driverPerson(driver),castPerson(cast[1].id)].map(opts=>{
    const p=buildPerson({...opts,lod:1,quality:'phone'});
    const shade = new T.Mesh(new T.PlaneGeometry(1.55,.8),new T.MeshBasicMaterial({color:0x000000,map:soft,transparent:true,depthWrite:false}));
    shade.rotation.x=-Math.PI/2;
    scene.add(p.group,shade);
    return {p,shade};
  });
  let walk:boolean|undefined;
  return {
    names: cast.map(c=>castById(c.id)!.first).join(' & '),
    render(renderer:T.WebGLRenderer,t:number,dt:number,reduced:boolean) {
      const size=renderer.domElement;
      camera.aspect=size.width/size.height;
      const shot=crewShot(t,reduced,camera.aspect);
      camera.fov=shot.fov; camera.position.set(...shot.eye); camera.lookAt(...shot.aim);
      camera.updateProjectionMatrix();
      lights.opacity=shot.lamps; beam.opacity=shot.lamps*.55;
      for(const {hinge,side} of wings) { hinge.visible=shot.open>0; hinge.rotation.y=side*shot.open*1.26; }
      const walking=shot.move<1;
      people.forEach(({p,shade},i)=>{
        const side=i-1;
        p.group.visible=shade.visible=shot.reveal;
        if (!shot.reveal) return;
        if (walk!==walking) p.play(walking?'walk':side===1?'talk':'idle');
        const {x,z,yaw}=blocking(side, shot.move);
        p.group.position.set(x,0,z); shade.position.set(x,.02,z);
        p.group.rotation.y=yaw;
        p.update(!reduced?dt:walk===undefined?1/30:0);   // (a still picture's first frame takes one step of time: with none, the walk keeps their feet, and them, where they were built)
      });
      if(shot.reveal) walk=walking;
      renderer.render(scene,camera);
      return shot.posed;
    },
    dispose() {
      for (const {p} of people) { scene.remove(p.group); p.dispose(); }
      // Only the foreground lights belong to us on the borrowed car.
      for(const m of [...playerCar.children]) if(m instanceof T.Mesh && m.material!==beam) playerCar.remove(m);
      scene.traverse(o=>{
        if (!(o instanceof T.Mesh)) return;
        o.geometry.dispose();
        if (o.parent?.name.startsWith('traffic-')) return; // shared traffic library
        o.material.dispose();
      });
      lights.dispose(); soft.dispose(); plate.dispose();
    },
  };
}

export function play(panel:HTMLDialogElement,status:HTMLElement,close:HTMLButtonElement,style:string,visit?:Visit) {
  const shot = stage(visit);
  const renderer = visit?.renderer ?? new T.WebGLRenderer({antialias:true,powerPreference:'low-power'});
  const exposure = renderer.toneMappingExposure, canvas = renderer.domElement, savedStyle = canvas.style.cssText;
  if (!visit) {
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5,Math.sqrt(1300000/(innerWidth*innerHeight))));
    renderer.setSize(innerWidth,innerHeight,false);
  }
  renderer.toneMappingExposure=1.1;
  const anchor=document.createComment('walking view');
  canvas.replaceWith(anchor); panel.prepend(canvas);
  canvas.style.cssText = 'display:block;position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const photo = document.createElement('button');
  photo.style.cssText = style + ';position:absolute;left:50%;bottom:max(6%,env(safe-area-inset-bottom));transform:translateX(-50%);white-space:nowrap';
  photo.textContent='Share group photo'; photo.hidden=true; panel.append(photo);
  status.style.maxWidth='60%';
  status.textContent=(visit?'Crew Arrival':'Preview')+' · '+shot.names;
  const still = visit?.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last=performance.now(), time=still?POSE:0, frame=0, done=false, padHeld=true;
  void facesReady().then(lunaReady).then(()=>{done=false;});   // (Luna's fine face paint follows a rough coat: a still picture is drawn again with it)
  const draw=(now:number)=>{
    const dt=Math.min(.1,(now-last)/1000); last=now;
    const pad=navigator.getGamepads?.()[0], a=!!pad?.buttons[0]?.pressed, b=!!pad?.buttons[1]?.pressed;
    if(!padHeld && b) { close.click(); return; }
    if(!padHeld && a && done) photo.click();
    padHeld=a||b;
    if (!done) {
      time=Math.min(POSE,time+dt);
      done=shot.render(renderer,time,dt,!!still);
      if(done) { close.textContent='Done'; photo.hidden=false; status.textContent=BAR_NAME+' · '+shot.names; }
    }
    frame=requestAnimationFrame(draw);
  };
  frame=requestAnimationFrame(draw);
  const resize=()=>{ if(!visit) renderer.setSize(innerWidth,innerHeight,false); done=false; };
  const lost=()=>close.click();
  canvas.addEventListener('webglcontextlost',lost);
  window.addEventListener('resize',resize);
  photo.onclick=async()=>{
    photo.disabled=true;
    try {
      // Re-draw in this task, before the WebGL canvas is cleared for presentation.
      shot.render(renderer,POSE,0,true);
      // (your parked car on Low marks its pixels with alpha 0, lot57/retro.ts: the shared picture is opaque)
      const gl=renderer.getContext();
      gl.colorMask(false,false,false,true); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT); renderer.resetState();
      const result=await shareImage(canvas,'oc-ultra-photo.png');
      photo.textContent=({shared:'Shared',saved:'Photo saved',declined:'Share group photo',failed:'Try again'})[result];
    } catch { photo.textContent='Try again'; } finally { photo.disabled=false; }
  };
  return ()=>{
    cancelAnimationFrame(frame); window.removeEventListener('resize',resize);
    canvas.removeEventListener('webglcontextlost',lost);
    shot.dispose();
    if(visit) { renderer.toneMappingExposure=exposure; canvas.style.cssText=savedStyle; anchor.replaceWith(canvas); }
    else { renderer.dispose(); renderer.forceContextLoss(); }
  };
}
