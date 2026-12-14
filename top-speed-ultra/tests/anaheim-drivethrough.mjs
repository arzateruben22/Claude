// node tests/anaheim-drivethrough.mjs frozen/top-speed-ultra.html [--measure] [--quality=low] [--time=day] [--ids=102,899,355,472,1055,124]
// A cruise governor fixes starting speed for every physics tick. Steering follows
// the mapped centreline. No pose resets, path changes or traffic edits after launch.
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const argv=process.argv.slice(2);
const opt=(name,d)=>argv.find(v=>v.startsWith('--'+name+'='))?.split('=')[1]??d;
const game=argv.find(v=>!v.startsWith('--'))??'dist/top-speed-ultra.html';
const ids=opt('ids','102,899,355,472,1055,124').split(',').map(Number);
const measure=argv.includes('--measure'),quality=opt('quality','low'),time=opt('time','day');
const args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'];
const browser=await chromium.launch({args});
const errors=[],failed=[];
try {
  const page=await browser.newPage({viewport:{width:375,height:812},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error' && /THREE.WebGLProgram|shader error|GL_INVALID|context lost/i.test(m.text())) errors.push(m.text());});
  page.setDefaultTimeout(900000);
  await page.addInitScript(s=>localStorage.setItem('tsu.settings',JSON.stringify(s)),{
    style:'standard',quality,time,v:6,qualityChosen:true,adaptive:false,density:'moderate',weather:'clear',handling:.35
  });
  await page.goto(pathToFileURL(resolve(game)).href);
  await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  await page.evaluate(time=>{
    const g=window.__game;
    g.hold(true); g.attract=false; g.mode='free'; g.setPaused(true); g.setCovered(false);
    g.setCam('chase'); g.resize(); g.env.set(time,'clear',true); g.weatherTick(0); g.env.flushEnv();
    Object.assign(g.input.c,{throttle:0,brake:0,steer:0,lookBack:false,lookPitch:0,lookYaw:0});
  },time);
  console.log('12 m/s | 120 Hz physics | 30 Hz streaming | 375px chase |',quality,time,'| draw columns: offset, street tiles, terrain, roads, drivers, clip, fog far, calls, triangles');
  for (const id of ids) {
    const row=await page.evaluate(id=>{
      const g=window.__game,p=g.phys,r=g.net.paths[id],inbound=id===124;
      const station=inbound?Math.min(r.end,366)-30:Math.min(70,r.end-8);
      const start=inbound?station-48:1;
      const dt=1/120,V=12,round=x=>+x.toFixed(4),tile=(x,z)=>Math.floor(x/160)+1000*Math.floor(z/160);
      const origin=r.at(station,0), failures=[], draw=[], cells=new Set(), compared=new Set();
      const check=(ok,msg)=>{if(!ok&&!failures.includes(msg))failures.push(msg);};
      g.leaveCity();g.setRoute(null);g.traffic.clear();g.traffic.reseed(7);
      if(inbound) {
        g.placeCar(r,start,0,V);g.stream(500);g.traffic.fill(g.view());
      } else {
        g.enterCity(r.at(0,0));
        const spur=g.city.graph.ramps.find(o=>o.departure.ramp===r);
        g.placeCar(spur.path(),start,0,V);g.updateDeparture();
      }
      g.stream(25);
      const city=g.city??g.approach?.city;
      if(!city) return {id,failures:['missing initial district']};
      // Analytic bounds of the local gantries in StreetMesh. Use each
      // district's actual slope, lift, signed support offset and tile residency.
      // The initial ca925f5 build has fixed stations and no sign descriptor.
      const signs=[];
      for(const road of city.graph.ramps) {
        const old=typeof road.gap!=='function';
        if(!old&&!road.sign)continue;
        const s=old?29:road.sign.s, off=old?road.width+1:road.sign.offset;
        const q=road.path().sample(s),pole=road.path().at(s,off);
        if(Math.hypot(q.x-origin.x,q.z-origin.z)>105)continue;
        signs.push({id:road.departure.ramp.id,q,pole,key:tile(q.x,q.z),half:old?3.64:Math.abs(off),y:old?5.62:5.8,hy:old?.605:.78});
      }
      const blocked=new Set();
      function inspect(a,b) {
        // Segment from the actual chase lens to the roofline, padded by
        // 15 cm for the near plane. Test the board and post independently.
        const inv=city.group.matrix.clone().invert();
        const from=a.clone().applyMatrix4(inv),to=b.clone().applyMatrix4(inv);to.y+=1.15;
        for(const {id,q,pole,key,half,y,hy} of signs) {
          if(!city.active.has(key)||Math.hypot(from.x-q.x,from.z-q.z)>18)continue;
          compared.add(id);
          const sn=Math.sin(q.h),cs=Math.cos(q.h);
          const local=(p,o,y)=>[-cs*(p.x-o.x)+sn*(p.z-o.z),p.y-y,sn*(p.x-o.x)+cs*(p.z-o.z)];
          function hit(o,y,bounds){
            const u=local(from,o,y),v=local(to,o,y);
            let lo=0,hi=1;
            for(let j=0;j<3;j++){
              const d=v[j]-u[j],h=bounds[j]+.15;
              if(Math.abs(d)<1e-8){if(Math.abs(u[j])>h)return false;continue;}
              const x=(-h-u[j])/d,z=(h-u[j])/d;
              lo=Math.max(lo,Math.min(x,z));hi=Math.min(hi,Math.max(x,z));
            }
            return lo<=hi;
          }
          if(hit(q,y,[half,hy,.11]))blocked.add(id+' board');
          if(hit(pole,3,[.1,3.1,.1]))blocked.add(id+' support');
        }
      }
      const camera=g.camera,root=g.car.root.position;
      g.car.update(0,1,p,false,g.time,g.path);
      g.chaseFwd.set(Math.sin(p.psi),0,Math.cos(p.psi));g.chasePos.copy(root);g.chasePos.y+=2.9;
      g.camBlend=1;g.updateCamera(0);
      let maxCam=0,maxYaw=0,maxDy=0,maxD=0,maxDv=0,minMove=Infinity,maxMove=0;
      let joined=false,preview=false,kept=0,drivers=0,preScreen=[],visibleKept=0,drop=null,join=null;
      let minTiles=Infinity,holes=0,terrainGaps=0,swaps=0,dist=start-station,steps=0;
      let prior=camera.position.clone(),lastView=false;
      let closest=Infinity,nearest=null,wallTicks=0,contactTicks=0,firstHit=null,worst=null;
      const collide=g.traffic.collide;
      let contacts=0;
      g.traffic.collide=function(...args){return contacts=collide.apply(this,args);};
      const size=root=>root.visible?root.children.filter(o=>o.isGroup&&o.visible).length:0;
      const thresholds=[-1,0,11];
      for(let i=1;i<=Math.ceil((station-start+20)*10);i++){
        // Follow the actual continuation as soon as the look-ahead point
        // reaches it. Ramp 102 turns 33 degrees into 666 just 8 m past the cut.
        // trackPath, the physics and traffic still choose the live path.
        const u=station+dist+8.5;
        const target=u>r.len&&r.next?r.next.at(u-r.len,0):r.at(Math.min(r.len,u),0);
        const extra=r.next?0:Math.max(0,u-r.len);
        const dx=target.x+extra*Math.sin(target.h)-p.x,dz=target.z+extra*Math.cos(target.h)-p.z;
        const k=2*(dx*Math.cos(p.psi)-dz*Math.sin(p.psi))/Math.max(1,dx*dx+dz*dz);
        const steer=-(Math.atan(2.7*k)+.55*(k*V-p.r)*2.7/V)/p.maxDelta();
        g.input.c.steer=Math.max(-1,Math.min(1,steer));
        p.vx=V;
        const before=!!g.city,x=p.x,y=p.y,z=p.z,h=p.psi;
        const view=g.traffic.rampView;
        const candidates=!joined&&dist>-.5?view?.cars?.slice():undefined;
        contacts=0;g.time+=dt;g.simulate(dt);steps=i;
        let projection=r.project(p.x,p.z,station+dist);
        dist=projection.s-station;
        if(projection.s>r.len&&r.next){
          projection=r.next.project(p.x,p.z,projection.s-r.len);
          dist=r.len+projection.s-station;
        }
        // Active collision participants only. Coasting cars previewed in the
        // other district are tracked separately by the transfer assertions.
        let close=Infinity,other=null;
        for(const c of g.traffic.cars){
          const d=Math.hypot(c.x-p.x,c.z-p.z);
          if(d<close){close=d;other=c;}
        }
        if(close<closest){closest=close;nearest={gap:round(close),s:round(dist+station),path:other.path.id};}
        wallTicks+=+!!p.grinding;
        contactTicks+=+(contacts>0);
        if(Math.abs(p.vx-V)>maxDv||(!firstHit&&(contacts||p.grinding))){
          const sample={tick:i,s:round(station+dist),path:g.path.id,d:round(projection.d),vx:round(p.vx),
            wall:!!p.grinding,contacts,nearest:other?round(close):null};
          if(p.grinding&&p.wallBuf.length===1){
            const w=p.wallBuf[0];sample.wallNormal=[round(w.nx),round(w.nz)];
          }
          if(!firstHit&&(contacts||p.grinding))firstHit=sample;
          if(Math.abs(p.vx-V)>maxDv)worst=sample;
        }
        const move=Math.hypot(p.x-x,p.z-z),dy=Math.abs(p.y-y),yaw=Math.abs(Math.atan2(Math.sin(p.psi-h),Math.cos(p.psi-h)));
        maxYaw=Math.max(maxYaw,yaw);maxD=Math.max(maxD,Math.abs(projection.d));
        maxDy=Math.max(maxDy,dy);maxDv=Math.max(maxDv,Math.abs(p.vx-V));
        minMove=Math.min(minMove,move);maxMove=Math.max(maxMove,move);
        if(Math.abs(dist)<5)cells.add(tile(p.x,p.z));
        if(!!g.city!==before) {
          swaps++;
          if(!joined){
            joined=true;join=[round(dist),round(move),round(dy),round(yaw),g.path.id];
            preview=!!view?.visible;
            drivers=candidates?.length??0;kept=candidates?.filter(o=>g.traffic.cars.includes(o)).length??0;
            preScreen=g.traffic.renderOrder.slice();
            check(inbound?g.city===city:g.path===r,'wrong transfer');
          }
        }
        if(i%4)continue;
        g.stream(1);g.car.update(4*dt,1,p,false,g.time,g.path);g.updateCamera(4*dt);
        camera.updateMatrixWorld(true);
        maxCam=Math.max(maxCam,prior.distanceTo(camera.position));prior.copy(camera.position);
        g.traffic.render(1,g.time,root,g.aoTrafficNear,g.trafficCamera);
        if(joined&&preScreen.length&&visibleKept===0)visibleKept=preScreen.filter(o=>g.traffic.renderOrder.includes(o)).length;
        const overlap=!!g.traffic.rampView, terrain=size(g.terrain.group),roads=size(g.roads.group);
        if(joined&&lastView&&!overlap&&drop===null)drop=round(dist);
        lastView=overlap;
        if(city.group.parent&&city.group.visible){
          inspect(camera.position,root);
          if(Math.abs(dist)<2){
            minTiles=Math.min(minTiles,city.active.size);
            if(!city.active.has(tile(p.x,p.z)))holes++;
          }
        }
        if(Math.abs(dist)<1&&overlap&&!terrain)terrainGaps++;
        if(thresholds.length&&dist>=thresholds[0]){
          thresholds.shift();
          g.weatherTick(4*dt);g.env.follow(root,camera,g.time,4*dt,g.carVel.set(V*Math.sin(p.psi),0,V*Math.cos(p.psi)));
          g.draw(1000+i*1000/120,4*dt);
          if(g.renderer.getContext().isContextLost())throw Error('context lost '+id);
          draw.push([round(dist),city.active.size,terrain,roads,g.traffic.renderOrder.length,+g.renderer.localClippingEnabled,
            Math.round(g.scene.fog?.far??0),g.perfCalls,g.perfTris]);
          check(g.perfCalls>0&&g.perfTris>0,'empty render');
        }
        if(dist>=14)break;
      }
      g.traffic.collide=collide;
      check(swaps===1&&joined&&dist>=14&&draw.length===3,'incomplete drive');
      check(preview&&drivers>0&&drivers===kept,'driver transfer');
      check(holes===0&&minTiles===25&&!terrainGaps,'tile or terrain gap');
      check(id!==1055||cells.size>1,'missed tile boundary');
      check(inbound||compared.has(id),'gantry not exercised');
      check(!blocked.size,'occluded');
      check(minMove>.09&&maxMove<.11&&maxDy<.04&&maxDv<.1&&maxYaw<.02&&maxCam<.8,'motion');
      g.leaveCity();
      check(!g.renderer.localClippingEnabled&&!g.traffic.rampView&&!g.departure&&!g.approach&&!city.group.parent,'cleanup');
      return {id,steps,join,drop,gantries:[...compared],blocked:[...blocked],pathTiles:cells.size,minTiles,holes,terrainGaps,
        move:[round(minMove),round(maxMove)],maxDy:round(maxDy),maxDv:round(maxDv),maxYaw:round(maxYaw),camStep:round(maxCam),
        nearest,wallTicks,contactTicks,firstHit,worst,lateral:round(maxD),drivers:kept+'/'+drivers,rendered:visibleKept+'/'+preScreen.length,draw,failures};
    },id);
    console.log(JSON.stringify(row));
    if(row.failures.length) failed.push([id,row.failures]);
  }
  if(errors.length)throw Error(errors.join('\n'));
  if(failed.length&&!measure)throw Error(JSON.stringify(failed));
  console.log(measure?'MEASURED':'PASS',ids.length,'drives,',failed.length,'with flags');
} finally { await browser.close(); }
