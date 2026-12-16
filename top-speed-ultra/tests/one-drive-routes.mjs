// node tests/one-drive-routes.mjs [dist/top-speed-ultra.html] [--width=375] [--proof]
// Check adjacent rendered frames across both changes of road ownership.
// The two CA-22 runs below also drive every tick through the former jump.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {open,close} from '../control/gfx/freeway-pass4/scripts/lib.mjs';
const opts=process.argv.slice(2), game=opts.find(a=>!a.startsWith('--'))??'dist/top-speed-ultra.html';
const only=Number(opts.find(a=>a.startsWith('--width='))?.split('=')[1]);
const proof=opts.includes('--proof');
if(proof) mkdirSync('tests/out/one-drive-routes',{recursive:true});
try {
  const {page,errors}=await open({game,dpr:1,settings:{density:'moderate',quality:'low',style:'retro'}});
  await page.evaluate(()=>{
    const g=window.__game;
    g.hold(true); g.setPaused(true); g.attract=false; g.mode='free'; g.setCovered(false);
    g.setCam('chase'); g.input.clear();
    Object.assign(g.input.c,{steer:0,throttle:0,brake:0,handbrake:false,lookBack:false,lookYaw:0,lookPitch:0});
  });
  for (const width of only?[only]:[375,1440]) {
    await page.setViewportSize({width,height:width===375?812:810});
    for(const inbound of [true,false]) {
      const {strip,...row}=await page.evaluate(async ({inbound,width,proof})=>{
        const check=(ok,msg)=>{if(!ok) throw Error(msg);};
        const g=window.__game, p=g.phys, r=g.net.paths[inbound?124:472], dt=1/120;
        const station=inbound?Math.min(366,r.end)-30:70;
        g.leaveCity(); g.setRoute(null); g.traffic.clear(); g.traffic.reseed(7); g.resize();
        const label=inbound?'CA-91 East':'I-5 North';
        if(inbound) {
          const source=g.net.paths[0], junction=source.out.find(j=>j.to===r);
          g.placeCar(source,junction.s-500,0,12);
          check(g.navigateTo(label),'no initial freeway plan');
          // A driver following another freeway route chooses an Anaheim exit.
          g.placeCar(r,station-1.04,0,12);
          g.followRoute(r,p.s); g.traffic.fill(g.view());
        } else {
          g.enterCity(r.at(0,0));
          const path=g.city.graph.ramps.find(l=>l.departure.ramp===r).path();
          const a=r.at(station-1.04,0), q=path.project(a.x,a.z,station);
          g.placeCar(path,q.s,0,12);
          p.x=p.px=a.x;p.z=p.pz=a.z;p.psi=p.ppsi=a.h;p.d=q.d;
          g.updateDeparture();
          check(g.navigateTo(label),'no street plan to freeway');
        }
        g.stream(1);
        const view=g.traffic.rampView, district=view?.city, cars=view?.cars.slice();
        check(view?.visible && district.ready && !view.joined && cars.length,'preview missing');
        const before=[p.x,p.y,p.z,p.psi,p.vx,district.time];
        g.updateSettings({...g.settings,quality:inbound?'high':'low',style:inbound?'standard':'retro',adaptive:false});
        await g.warmIdle();
        check(view===g.traffic.rampView && view.visible && view.city===district &&
          g.renderer.localClippingEnabled && cars.every((c,i)=>view.cars[i]===c),'preset replaced overlap');
        check([p.x,p.y,p.z,p.psi,p.vx,district.time].every((v,i)=>v===before[i]),'preset shifted pose or time');
        const image=document.createElement('canvas'), cell=width===375?132:232;
        image.width=cell*6; image.height=Math.round(cell*innerHeight/width);
        const ctx=image.getContext('2d',{willReadFrequently:true}), cam=g.camera,root=g.car.root.position;
        function draw(s) {
          g.car.update(s,1,p,false,g.time,g.path);g.updateCamera(s);cam.updateMatrixWorld(true);
          g.traffic.render(1,g.time,root,g.aoTrafficNear,g.trafficCamera);
          g.weatherTick(s);g.env.follow(root,cam,g.time,s,g.carVel.set(p.vx*Math.sin(p.psi),0,p.vx*Math.cos(p.psi)));
          g.draw(performance.now(),s);
        }
        g.car.update(0,1,p,false,g.time,g.path);g.chaseFwd.set(Math.sin(p.psi),0,Math.cos(p.psi));
        g.chasePos.copy(root);g.chasePos.y+=2.9;g.camBlend=1;
        draw(0);
        const frames=[], prior=cam.position.clone();
        let previous, switched=-1;
        for(let frame=0;frame<6;frame++) {
          const start=performance.now(), old=view.joined;
          for(let k=0;k<4;k++) {
            const x=p.x,y=p.y,z=p.z;
            g.time+=dt;g.simulate(dt);
            const travel=Math.hypot(x-p.x,z-p.z);
            check(travel>.09 && travel<.11 && Math.abs(p.y-y)<.02 && !p.impacts.length,'pose discontinuity');
          }
          g.stream(1);
          const simulation=performance.now()-start;
          if(view.joined!==old) {
            check(switched===-1 && view.joined,'multiple switches'); switched=frame;
            check(g.routeName===label && (inbound?g.streetRoute?.legs[0].path===g.path:g.routeTarget?.label===label),
              'lost destination');
            check(cars.every(c=>g.traffic.cars.includes(c)),'replaced preview traffic');
          }
          check(view===g.traffic.rampView && view.visible && district.ready && district.group.parent===g.scene &&
            g.renderer.localClippingEnabled && !g.venueState,'dropped view');
          draw(4*dt);
          const step=prior.distanceTo(cam.position); prior.copy(cam.position);
          check(step<.8 && g.perfCalls>0 && g.perfTris>0,'camera cut or empty render');
          ctx.drawImage(g.renderer.domElement,frame*cell,0,cell,image.height);
          const pixels=ctx.getImageData(frame*cell,0,cell,image.height).data;
          let bright=0,difference=0;
          for(let i=0;i<pixels.length;i+=4) {
            bright+=+(pixels[i]+pixels[i+1]+pixels[i+2]>90);
            if(previous) difference+=Math.abs(previous[i]-pixels[i]);
          }
          check(bright>pixels.length/80 && (!previous || difference>100),'blank or identical frame');
          previous=pixels;
          frames.push({sim:+simulation.toFixed(2),ms:Math.round(performance.now()-start),step:+step.toFixed(3)});
        }
        check(switched===2 && !!g.city===inbound,'wrong crossing tick');
        // SwiftShader time includes synchronous readback. Compare the actual
        // transfer against the same scene on each side, never against device FPS.
        const rest=frames.filter((_,i)=>i!==switched), at=frames[switched];
        check(at.sim<=Math.max(...rest.map(r=>r.sim))*4+80,'world rebuilt at transfer '+JSON.stringify(frames));
        check(at.ms<=Math.max(...rest.map(r=>r.ms))*4+120,'render stall at transfer '+JSON.stringify(frames));
        g.leaveCity();
        check(!g.traffic.rampView && !g.renderer.localClippingEnabled && !district.group.parent,'overlap leak');
        return {id:r.id,width,quality:g.settings.quality,drivers:cars.length,frames,switched,
          strip:proof?image.toDataURL('image/jpeg',.8):null};
      },{inbound,width,proof});
      console.log(JSON.stringify(row));
      if(strip) writeFileSync('tests/out/one-drive-routes/'+width+'-'+row.id+'.jpg',Buffer.from(strip.split(',')[1],'base64'));
    }
  }
  for(const width of only?[only]:[375,1440]){
    await page.setViewportSize({width,height:width===375?812:810});
    await checkReturns(page,width,proof);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS road ownership, preset continuity, frame pacing, CA-22 returns');
}finally{await close();}

async function checkReturns(page,width,proof){
  const returns=await page.evaluate(({proof,width})=>{
    const g=window.__game,p=g.phys,rows=[];
    for(const id of [339,1016]) {
      const r=g.net.paths[id], target=id===339?128:557;
      g.leaveCity();g.setRoute(null);g.traffic.clear();g.traffic.reseed(7);
      g.placeCar(r,r.end-(id===339?79:34),0,12);g.stream(100);
      const sheet=document.createElement('canvas'),w=width===375?128:224;
      const h=Math.round(w*innerHeight/innerWidth),ctx=sheet.getContext('2d',{willReadFrequently:true});
      sheet.width=w*3;sheet.height=h;
      let count=0,prior,firstTraffic;
      const sample=()=>{
        const cam=g.camera,dt=1/30;
        g.car.update(dt,1,p,false,g.time,g.path);g.updateCamera(dt);cam.updateMatrixWorld(true);
        g.traffic.render(1,g.time,g.car.root.position,g.aoTrafficNear,g.trafficCamera);
        g.weatherTick(dt);g.env.follow(g.car.root.position,cam,g.time,dt,g.carVel.set(p.vx*Math.sin(p.psi),0,p.vx*Math.cos(p.psi)));
        g.draw(performance.now(),dt);
        if(!g.perfCalls || !g.perfTris || !g.traffic.cars.length)throw Error('Empty CA-22 view '+id);
        ctx.drawImage(g.renderer.domElement,w*count,0,w,h);
        const px=ctx.getImageData(w*count++,0,w,h).data;
        let bright=0,difference=0;
        for(let i=0;i<px.length;i+=4){
          bright+=+(px[i]+px[i+1]+px[i+2]>90);
          if(prior)difference+=Math.abs(px[i]-prior[i]);
        }
        if(bright<=px.length/80 || (prior && difference<=100))throw Error('Frozen or dark return '+id);
        prior=px;
      };
      g.setCam('cockpit');g.camBlend=1;
      let peak=0,steps=0,minV=Infinity;
      for(;steps<4200 && g.path.id!==target;steps++) {
        const x=p.x,z=p.z;
        // Turn onto the linked CA-22 West segment. The East loop has
        // its own guide, as for every other temporary freeway return.
        let steer=0;
        if(id===1016) {
          const s=p.s+8.5,t=s>r.len?r.next.at(s-r.len,0):r.at(s,0),v=p.vx;
          const dx=t.x-x,dz=t.z-z;
          const k=2*(dx*Math.cos(p.psi)-dz*Math.sin(p.psi))/Math.max(1,dx*dx+dz*dz);
          steer=-(Math.atan(2.7*k)+.55*(k*v-p.r)*2.7/v)/p.maxDelta();
        }
        Object.assign(g.input.c,{steer:Math.max(-1,Math.min(1,steer)),throttle:.25,brake:0});
        g.time+=1/120;g.simulate(1/120);
        if(steps%4===0) g.stream(1);
        if(steps===12){firstTraffic=g.traffic.cars.length;sample();}
        if(steps===90)sample();
        peak=Math.max(peak,Math.hypot(p.x-x,p.z-z));minV=Math.min(minV,p.vx);
        if(g.city || g.approach || g.venueState || p.impacts.length || peak>.29 || minV<6)
          throw Error('CA-22 return discontinuity '+JSON.stringify({id,steps,path:g.path.id,peak,minV}));
      }
      if(g.path.id!==target) throw Error('missing CA-22 continuation '+id);
      sample();
      if(count!==3)throw Error('Shortened CA-22 return '+id);
      rows.push({id,target,peak,minV,steps,firstTraffic,frames:count,
        strip:proof?sheet.toDataURL('image/jpeg',.8).split(',')[1]:null});
    }
    return rows;
  },{proof,width});
  for(const {strip,...stats} of returns){
    if(strip)writeFileSync('tests/out/one-drive-routes/'+width+'-'+stats.id+'.jpg',Buffer.from(strip,'base64'));
    console.log(stats);
  }
}
