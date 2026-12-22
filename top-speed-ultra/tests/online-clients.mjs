// Node 24, two isolated Chromium clients, real server admission and real three.js matrices.
// Virtual time makes one-way latency and drops independent of SwiftShader's frame rate.
import { chromium } from 'playwright';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { DriveHub } from '../server/drive/hub.ts';
import { Roads } from '../server/drive/roads.ts';
import { bakeRoads, testRun } from '../server/drive/bake-roads.mjs';

const roadData=await bakeRoads(), road=testRun(roadData);
let time=0;
const hub=new DriveHub(new Roads(roadData),()=>time,{tune:'unleashed'});
const users=[{accountId:'fixtureA',ageBand:'13-17',social:true},{accountId:'fixtureB',ageBand:'18+',social:true}];
const cars=[
  {car:'rossini-gt',plate:'OC1682',character:'mateo-reyes',paint:0xe5934c},
  {car:'rossini-brio',plate:'OC0941',character:'danny-tran',paint:0x21baf3},
];
const code=await build({stdin:{contents:`
  import { DriveClient } from './src/net/online/session';
  import { GhostFleet } from './src/net/online/ghosts';
  import * as THREE from 'three';
  window.makeClient=(vehicle,clock)=>{
    const client=new DriveClient(vehicle), fleet=new GhostFleet();
    const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(50,2,.1,80);
    const renderer=new THREE.WebGLRenderer({antialias:false});
    renderer.setSize(160,80);
    document.body.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xffffff,0x996677,2),fleet.group);
    const matrix=new THREE.Matrix4(), paint=new THREE.Color();
    window.connect=async invite=>{
      if (await client.join(window.enter,'free') || await client.join(window.enter,'pursuit',true)) throw Error('closed by default');
      if (!await client.join(window.enter,'free',true,invite)) throw Error('rejected');
      // A synthetic request takes 75 ms to reach the authority and another
      // 75 to return. Each page has its own unrelated monotonic clock.
      client.ping(clock,75,clock+150);
      return client.code;
    };
    window.step=({t,pose,packets,render})=>{
      const now=t+clock;
      for(const packet of packets) if(!client.receive(packet,now)) throw Error('invalid relay');
      const snapshot=client.send(now,{...pose,travel:pose.h,lift:0});
      const peers=client.sample(now);
      fleet.update(peers,.025,pose);
      if (!peers.length) return {snapshot, count:fleet.body.count};
      if (fleet.body.count!==1) throw Error('expected exactly one ghost');
      fleet.body.getMatrixAt(0,matrix);
      fleet.body.getColorAt(0,paint);
      const [x,y,z]=matrix.elements.slice(12,15);
      let draws=0;
      if(render) {
        camera.position.set(0,pose.y+4,12);
        camera.lookAt(0,pose.y,0);
        renderer.render(scene,camera);
        draws=renderer.info.render.calls;
        if(draws!==4) throw Error('missing instanced car: '+draws);
      }
      return {snapshot, count:1, x:x+pose.x,y,z:z+pose.z,tag:fleet.tags[0],paint:paint.getHex(),draws};
    };
    window.closedSession=()=>{
      client.close();
      fleet.update(client.sample(clock+20000),.025,{x:0,z:0});
      const gone=!fleet.body.count && !client.code && !client.send(clock+20000,{});
      fleet.dispose(); renderer.dispose(); return gone;
    };
  };
`,resolveDir:process.cwd()},define:{'import.meta.env':'{}'},bundle:true,format:'iife',write:false});
const opts={headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']};
const browser=await chromium.launch(opts).catch(()=>chromium.launch({...opts,executablePath:'/opt/pw-browsers/chromium'}));
try {
  const pages=await Promise.all(users.map(()=>browser.newPage({viewport:{width:375,height:812}})));
  const errors=[],members=[];
  await Promise.all(pages.map(async(p,i)=>{
    p.on('pageerror',e=>errors.push(e.message));
    await p.exposeFunction('enter',invite=>{
      // The IPC binding authenticates a fixed test principal per context.
      // The browser may supply only the invite code, never the identity.
      const membership=hub.join(users[i],invite);
      members[i]=membership;
      return membership;
    });
    await p.addScriptTag({content:code.outputFiles[0].text});
    await p.evaluate(([car,clock])=>window.makeClient(car,clock),[cars[i],i?35700:1400]);
  }));
  assert.equal(hub.join(users[0]).reason,'disabled');
  hub.setEnabled(true);
  const invite=await pages[0].evaluate(()=>window.connect());
  assert.equal(await pages[1].evaluate(code=>window.connect(code),invite),invite);
  const [host,guest]=members;
  assert.deepEqual([host.chat,guest.chat],[false,false]);
  const identities=[host.id,guest.id];
  const uplink=[],downlink=[[],[]],samples=[[],[]],sent=[0,0],lost=[0,0],renders=[0,0];
  // One drop per twenty packets, staggered across the two senders.
  const drop=[[3,31,47,74,98],[14,22,56,61,87]];
  const horizon=10000;
  for(let elapsed=0;elapsed<horizon;elapsed+=25) {
    time=elapsed+150;
    while (uplink[0]?.when<=time) {
      const {source,p}=uplink.shift();
      const result=hub.submit(users[source].accountId,p);
      assert(result.ok,JSON.stringify({source,elapsed,reason:result.reason}));
      assert.deepEqual(result.recipients,[identities[1-source]]);
      assert(!JSON.stringify(result.packet).includes('fixture'));
      if (drop[source].includes(p.seq)) lost[source]++;
      else downlink[1-source].push({when:time+75,packet:result.packet});
    }
    const poses=users.map((_,i)=>road(elapsed/1000,i*3.66));
    const frames=await Promise.all(pages.map((page,i)=>{
      const packets=[];
      while (downlink[i][0]?.when<=time) packets.push(downlink[i].shift().packet);
      return page.evaluate(data=>window.step(data),{t:time,pose:poses[i],packets,render:elapsed%250===0});
    }));
    for(const [i,frame] of frames.entries()) {
      if(frame.snapshot) {
        assert.equal(elapsed%100,0);
        assert.equal(frame.snapshot.seq,++sent[i]);
        uplink.push({when:time+75,source:i,p:frame.snapshot});
      }
      if(elapsed<150) { assert.equal(frame.count,0); continue; }
      assert.equal(frame.count,1);
      const {car,plate,character,paint}=cars[1-i];
      assert.deepEqual(frame.tag,{id:identities[1-i],label:members[1-i].label,car,character,plate});
      assert.equal(frame.paint,paint);
      if(frame.draws) renders[i]++;
      const truth=poses[1-i], error=Math.hypot(frame.x-truth.x,frame.y-truth.y,frame.z-truth.z);
      assert(error<=.5,JSON.stringify({i,elapsed,error,frame,truth}));
      samples[i].push(error);
    }
  }
  assert.deepEqual(sent,[100,100]);
  assert.deepEqual(lost,[5,5]);
  assert.deepEqual(renders,[39,39]);
  assert.deepEqual(samples.map(list=>list.length),[394,394]);
  // Keep the final two uploads in the same rate/position checks.
  for (const {when,source,p} of uplink) {
    time=when;
    const result=hub.submit(users[source].accountId,p);
    assert(result.ok,result.reason);
  }
  hub.setEnabled(false);
  assert.equal(hub.submit(users[0].accountId,{}).reason,'disabled');
  for (const page of pages) assert(await page.evaluate(()=>window.closedSession()));
  assert.deepEqual(errors,[]);
  console.log('PASS two isolated clients, CA-91 West, 100 mph, 10 Hz, 75+75 ms, 5% loss each way');
  for(const [i,list] of samples.entries()) {
    list.sort((a,b)=>a-b);
    console.log('client',i+1,'samples',list.length,'rendered',renders[i],'mean', (list.reduce((a,b)=>a+b,0)/list.length).toFixed(4),'p95',list[Math.ceil(.95*list.length)-1].toFixed(4),'max',list.at(-1).toFixed(4),'m');
  }
} finally { await browser.close(); }
