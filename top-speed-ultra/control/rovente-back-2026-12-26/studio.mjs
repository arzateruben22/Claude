// node control/rovente-back-2026-12-26/studio.mjs path/to/game-source tag [pilot|full|hero|retro-night]
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const [dir, tag, mode = 'pilot'] = process.argv.slice(2),
  root = resolve(dir),
  out = 'tests/out/gallery/' + tag;
const hero = mode === 'hero';
const pair = readFileSync(root + '/src/preview/car-doors.ts', 'utf8').includes('function addRoventeDoors(');
mkdirSync(out, { recursive: true });
const bundle = await build({
  stdin: {
    contents: `
import * as T from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {buildCar} from './src/preview/car';
import {addCarDoor ${pair ? ',addRoventeDoors' : ''}} from './src/preview/car-doors';
import {GAME_RETRO,Stylizer} from './src/game/render/style';
import {tailFill,setTailFill,TAIL_FILL_NIGHT} from './src/preview/cabin-light';
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(${hero ? '1260,576' : '390,844'});r.toneMapping=T.ACESFilmicToneMapping;
const sc=new T.Scene(),cam=new T.PerspectiveCamera(45,${hero ? '1260/576' : '390/844'},.04,120);
sc.environment=new T.PMREMGenerator(r).fromScene(new RoomEnvironment(),.02).texture;
const sky=new T.HemisphereLight(0xddeaff,0x927868,1.3);sc.add(sky);
const key=new T.DirectionalLight(0xffeee0,2.1),rim=new T.DirectionalLight(0xb4d2ff,2);sc.add(key,rim);
key.position.set(3,4,3);rim.position.set(-3,2,-4);
const floor=new T.Mesh(new T.CircleGeometry(48,80),new T.MeshStandardMaterial({color:0x414851,roughness:.5,metalness:.18}));floor.rotation.x=-Math.PI/2;sc.add(floor);
const retro=new Stylizer(r,GAME_RETRO);
const views={
 rear:[0,1.02,7.4,0,.62,1,2.78],corner:[4.25,2,6.05,-.14,.53,.38,5.32],
 side:[8,.95,.15,0,.64,0,5.57],doors:[-3.9,1.65,-6.0,.15,.91,-.48,5.66],
 brake:[0,.62,6.1,0,.61,1,3.16],target:[2.81,.72,7.16,-.022,.609,.85,3.60],
 hero:[2.81,.72,7.16,-.022,.609,.85,3.60],nose:[0,.7,-7.3,0,.65,-1,2.92],top:[0,6,2.8,0,.5,.1,2.9],
};
window.shoot=(quality,colour,night,which,id='rossini-scarlatta')=>{
 const low=quality==='low', q=low?'phone':'high';
 sc.background=new T.Color(night?0x101727:0x687383);sc.fog=new T.Fog(sc.background,9,32);
 sc.environmentIntensity=night?.25:${hero ? 1.45 : 1}; sky.intensity=night?.29:1.45;
 key.intensity=night?.35:${hero ? 3.5 : 2.05};rim.intensity=night?.95:2.2; r.toneMappingExposure=night?.67:${hero ? 1.14 : 1};
 const doors=which.includes('doors'), paint=colour===0?undefined:colour;
 const g=buildCar({car:id,paint,quality:q,doorMirror:doors?${pair ? "'both'" : 'true'}:false});
 const m=g.userData.materials;
 if(id==='rossini-scarlatta'){
  g.userData.tailFillAt=new T.Vector3(0,.55,2.49);g.userData.tailFill=TAIL_FILL_NIGHT;
  tailFill([m.grilleMesh,m.carbon,m.dark]);
  setTailFill(night?1:0,g);
 }
 const d=doors?${pair ? 'addRoventeDoors(g,q)' : "addCarDoor(g,id,'butterfly',q)"}:null;
 if(low)retro.style(g);
 sc.add(g);
 const imgs={};
 for(const name of which){
  d?.set(name==='doors'?1:0);
  const braking=name==='brake';
  const haze=g.getObjectByName('brakeGlow');if(haze)haze.visible=braking;
  const spill=g.getObjectByName('ember');
  let drawn=false;
  if(spill){spill.visible=!!night;spill.onAfterRender=()=>{drawn=true;};}
  const tail=g.getObjectByName('tail');if(tail){const levels=m.tail.userData.levels??[1.6,5];tail.material.emissiveIntensity=m.tail.emissiveIntensity=levels[+braking];}
  const [x,y,z,X,Y,Z,w]=views[name];
  cam.position.set(x,y,z);cam.lookAt(X,Y,Z);
  const len=cam.position.distanceTo(new T.Vector3(X,Y,Z));cam.fov=2*Math.atan(w*.5/len/cam.aspect)*180/Math.PI;cam.updateProjectionMatrix();
  r.render(sc,cam);
  if(spill && drawn!==night)throw Error(quality+' '+name+' diffuser spill draw state '+drawn+' at night='+night);
  // As in Game.drawShipped, paint stores the bloom contribution in alpha.
  // Copy the RGB as rendered, without treating that channel as coverage.
  const gl=r.getContext();
  gl.colorMask(false,false,false,true);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.colorMask(true,true,true,true);r.state.buffers.color.reset();
  imgs[name]={data:r.domElement.toDataURL('image/jpeg',.96).split(',')[1],calls:r.info.render.calls-1,tris:r.info.render.triangles-80};
 }
 sc.remove(g);d?.dispose();g.traverse(o=>o.geometry?.dispose());return imgs;
};`,
    resolveDir: root,
  },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  define: { 'import.meta.env': '{}' },
  write: false,
});
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  page.on('pageerror', (e) => console.error(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 300));
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const colours = mode === 'full' || mode === 'retro-night' ? { red: 0, black: 0x111319, white: 0xf3f3f0, blue: 0x1454c6 } : { red: 0 };
  for (const q of mode === 'retro-night' ? ['low'] : mode === 'pilot' || hero ? ['high'] : ['high', 'low'])
    for (const night of mode === 'retro-night' ? [true] : mode === 'pilot' ? [false] : [false, true])
      for (const [colour, hex] of Object.entries(colours)) {
        const key = [q, night ? 'night' : 'day', colour].join('-');
        const names = hero
          ? ['hero']
          : mode === 'pilot'
            ? ['rear', 'corner', 'side', 'target']
            : ['corner', 'side', 'brake', 'target', 'doors'];
        const images = await page.evaluate((a) => window.shoot(...a), [q, hex, night, names]);
        for (const [name, info] of Object.entries(images)) {
          writeFileSync(out + '/' + key + '-' + name + '.jpg', Buffer.from(info.data, 'base64'));
          console.log(key, name, info.calls, info.tris);
        }
      }
} finally {
  await browser.close();
}
