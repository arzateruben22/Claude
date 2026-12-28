// Standalone studio, driver and parked-car modules. No on-foot build required.
import {venueBrowser} from './venue-browser.mjs';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const result=await build({stdin:{resolveDir:process.cwd(),contents:`
  export * from './src/ultra/atelier';
  export * from './src/ultra/bridge';
  export {applyPearl} from './src/ultra/pearl';
  export {PlayerCar} from './src/game/vehicle/PlayerCar';
  export {lookFor} from './src/game/drivers';
  export {CAR_IDS} from './src/preview/car-shape';
  export {yourCar} from './src/onfoot/lot57/lot';
  export {buildReveal} from './src/preview/reveal';
  export {buildCar} from './src/preview/car';
  export {WebGLRenderer,ACESFilmicToneMapping} from 'three';
`},bundle:true,format:'iife',globalName:'studio',write:false,define:{'import.meta.env':'{}',__PRIVATE_GARAGE__:'true',__HALO__:'true'},
  loader:{'.webp':'dataurl','.glb':'dataurl'}});   // (the Halo's driver brings the characters' faces)
const dir='tests/out/r8-studio';
mkdirSync(dir,{recursive:true});
const browser=await venueBrowser();
try{
  const pg=await browser.newPage(),errors=[];
  pg.on('pageerror',e=>errors.push(e.message));
  pg.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,900));console.log(errors.at(-1));}});
  await pg.route('https://local.invalid/',r=>r.fulfill({contentType:'text/html',
    body:'<!doctype html><div id="root" data-build="owner-test"></div>'}));
  await pg.goto('https://local.invalid/');
  await pg.addScriptTag({content:result.outputFiles[0].text});
  const photos=await pg.evaluate(()=>{
    const {buildReveal,study,wearBody,wearPearl,WebGLRenderer,ACESFilmicToneMapping}=studio;
    const r=new WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    r.setSize(640,360);r.toneMapping=ACESFilmicToneMapping;
    const shots=[];
    for(const [design,views] of [['aurora_wrap',['front']],['oc_vespera',['front','rear','doors']],['oc_monarch',['front','rear']],['oc_halo',['rear','front','doors']]]){
      for(const view of views){
        const on=design==='oc_halo'||design==='oc_monarch'?'vela-e':'rossini-corsa',stage=buildReveal(r,'high',on);   // (the Halo and the Monarch are bodies over the Vela E now, not studies)
        // (as the Garage dresses it: a wrap or a body on the stage, the doors by its button; the Monarch by the owner's study)
        if(design==='aurora_wrap')wearPearl(stage,on,'high');else if(design==='oc_monarch')study(stage,design,view,true);else wearBody(stage,design,'high');
        const pose=stage.pose(1.7,'wake');if(view==='doors')stage.setDoors(1);if(view==='rear'&&design!=='oc_monarch')stage.car.rotation.y+=Math.PI;r.toneMappingExposure=pose.exposure;r.render(stage.scene,stage.camera);
        shots.push([design+'-'+view,r.domElement.toDataURL('image/jpeg',.88),r.info.render.calls,r.info.render.triangles]);
        stage.dispose();
      }
    }
    r.dispose();return shots;
  });
  for(const [name,bytes,draws,tris] of photos){
    assert.ok(bytes.length>2200,name+' empty');
    writeFileSync(dir+'/'+name+'.jpg',Buffer.from(bytes.split(',')[1],'base64'));
    console.log(name,draws+' calls',tris+' triangles');
  }
  assert.deepEqual(errors,[]);
  console.log(await pg.evaluate(()=>{
    const {installUltra,applyPearl,PlayerCar,lookFor,buildCar,yourCar,CAR_IDS}=studio;
    function check(x,m){if(!x)throw new Error(m)}
    installUltra(()=>({owned:[],equipped:{}}));
    for(const q of ['phone','high'])for(const car of CAR_IDS){
      const body=buildCar({car,quality:q});
      const before=body.children.map(m=>[m,m.material,m.geometry]);
      const timer=applyPearl(body,car,q,true);timer.frame(600);
      const uniforms=new Set();
      for(const [m,mat,g] of before){
        check(g===m.geometry,'geometry changed on '+car);
        if(m.name==='paint'||m.name==='mirrorPaint'){
          check(m.material!==mat,car+' missing pearl');
          uniforms.add(m.material.userData.aurora);
        }else check(m.material===mat,car+' overpainted '+m.name);
      }
      check(uniforms.size===1&&[...uniforms][0].value===(q==='high'?.5:-1),car+' cue sharing');
      timer.dispose();
    }
    const player=new PlayerCar(),car='rossini-corsa';
    const opts={car,paint:0x612830,quality:'phone',mirrors:'env',look:lookFor('closer','m',0),presentation:'m',nails:null};
    player.configure(opts);
    const seat=player.eye.position.clone(),wheels=player.wheels.map(w=>w.steer.position.clone());
    const stall={x:8,z:10,face:.5};
    const normal=yourCar(stall,car,opts.paint,'phone');
    for(const id of ['aurora_wrap','oc_vespera','']){
      installUltra(()=>({owned:[id],equipped:{[id==='aurora_wrap'?'paint':'body']:id}}));
      player.planBodywork(id);player.configure(opts);
      check(seat.equals(player.eye.position),'moved seat');
      check(wheels.every((v,i)=>v.equals(player.wheels[i].steer.position)),'moved axle');
      const lot=yourCar(stall,car,opts.paint,'phone');
      for(const k of Object.keys(normal.collider))if(k!=='id')
        check(lot.collider[k]===normal.collider[k],'collider '+k);
      if(id==='oc_vespera'){
        player.setOutsideView(true);check(player.shell.group.visible,'missing shell');
        player.setOutsideView(false);check(!player.shell.group.visible,'camera obstructed');
        check(!!lot.group.getObjectByName('oc_vespera'),'missing parked shell');
      }
      if(id==='aurora_wrap')check(lot.group.getObjectByName('paint').material.name===id,'parked pearl');
    }
    check(!player.shell&&!player.pearl,'style survived removal');
    // the Halo over its own donor: the seat stays, its shell stands outside, its own bonnet is all that shows from the seat, its parked car floats down onto its skids
    const vela='vela-e',on={...opts,car:vela};player.configure(on);
    const eye=player.eye.position.clone(),plain=yourCar(stall,vela,opts.paint,'phone');
    studio.tryBody('oc_halo');player.planBodywork('oc_halo');player.configure(on);
    check(eye.equals(player.eye.position),'the Halo moved the seat');
    player.setOutsideView(true);check(player.shell.group.visible&&!player.shell.seat.visible,'the Halo from outside');
    player.setOutsideView(false);check(!player.shell.group.visible&&player.shell.seat.visible,'the Halo from the seat');
    const down=yourCar(stall,vela,opts.paint,'phone');check(!!down.group.getObjectByName('oc_halo'),'missing parked Halo');
    for(const k of Object.keys(plain.collider))if(k!=='id')check(down.collider[k]===plain.collider[k],'the Halo\'s collider '+k);
    studio.tryBody('');player.planBodywork('');player.configure(on);check(!player.shell,'the Halo survived removal');
    return 'PASS six cars × two qualities, one paint sweep per car, original seats, wheels and parked colliders';
  }));
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
