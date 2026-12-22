// CPU-only. No build or browser required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { venueBuffers, venueRatio } from '../src/onfoot/engine/venue-resolution.ts';

for (const venue of ['stoppage','lot57']) {
  test(venue+' smooths edges in display space on every phone and tablet and keeps the sun map', () => {
    // Both venues pass their preset's maxPR 2 into venueRatio.
    const buffers = (w,h,dpr,phone=true) => venueBuffers(venue,phone,w,h,venueRatio(venue,'ultra',phone,w,h,Math.min(2,dpr)));
    assert.deepEqual(buffers(375,812,1),{screenAA:false,shadowLimit:2048});
    assert.deepEqual(buffers(1440,810,2,false),{screenAA:false,shadowLimit:4096});
    for (const [w,h] of [[375,812],[393,852],[852,393]]) {
      assert.deepEqual(buffers(w,h,3),{screenAA:true,shadowLimit:2048});
    }
    for (const [w,h] of [[430,932],[440,956],[820,1180],[800,1280],[1024,1366]]) {
      assert.deepEqual(buffers(w,h,2),{screenAA:true,shadowLimit:venue==='stoppage'?1536:2048});
      assert.deepEqual(buffers(h,w,2),buffers(w,h,2));
    }
  });
  test(venue+' preserves desktop, HD, Retro, DPR 1 and native-sized targets', () => {
    for (const q of ['hd','low','ultra']) {
      assert.equal(venueRatio(venue,q,true,393,852,2),2);
      assert.equal(venueRatio(venue,q,false,1440,810,2),2);
      assert.equal(venueRatio(venue,q,true,375,812,1),1);
      assert.equal(venueRatio(venue,q,true,320,480,1.5),1.5);
    }
  });
  test(venue+' Ultra keeps every phone pixel and uses the same tablet budget in either orientation', () => {
    for (const [w,h] of [[393,852],[375,812],[430,932],[440,956],[820,1180],[800,1280],[1024,1366]]) {
      const r=venueRatio(venue,'ultra',true,w,h,2);
      for(const preset of ['low','hd','ultra']) {
        assert.equal(venueRatio(venue,preset,true,h,w,2),r);
        assert.equal(venueRatio(venue,preset,true,w,h,2),r);
      }
      const pixels=Math.floor(w*r)*Math.floor(h*r);
      if(w<=440) assert.equal(pixels,w*h*4);
      else assert.ok(r>1 && r<2 && pixels<=1700000 && pixels>1700000*.99,String(pixels));
    }
  });
}

test('a phone that has already lost its graphics draws less on foot, and Low stays as it was',()=>{
  for (const venue of ['stoppage','lot57']) {
    for (const q of ['hd','ultra']) assert.equal(venueRatio(venue,q,true,393,852,2,true),1.2);
    assert.equal(venueRatio(venue,'low',true,393,852,2,true),2);
    assert.equal(venueRatio(venue,'ultra',false,1440,810,2,true),2);
    assert.deepEqual(venueBuffers(venue,true,393,852,1.2,true),{screenAA:true,shadowLimit:1024});
  }
});

test('a tablet of any make gets the phone buffers on foot, a desktop never does',async()=>{
  const {navigator:nav}=globalThis;
  const on=async (n,{ua='',touch=false,w,h,search=''})=>{
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:ua,platform:'',maxTouchPoints:touch?5:0}});
    globalThis.location={search}; globalThis.screen={width:w,height:h};
    globalThis.matchMedia=q=>({matches:touch && q==='(pointer: coarse)'});
    const {deviceClass,walkingPhone}=await import('../src/game/render/budget.ts?'+n);
    return [deviceClass().phone,walkingPhone()];
  };
  assert.deepEqual(await on(1,{ua:'Linux; Android 15; Tablet',touch:true,w:800,h:1280}),[false,true]);
  assert.deepEqual(await on(2,{ua:'iPad',touch:true,w:820,h:1180}),[true,true]);
  assert.deepEqual(await on(3,{ua:'Linux; Android 15; Mobile',touch:true,w:393,h:852}),[true,true]);
  assert.deepEqual(await on(4,{ua:'Macintosh',w:1440,h:900}),[false,false]);
  assert.deepEqual(await on(5,{touch:true,w:393,h:852,search:'?device=desktop'}),[false,false]);
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:nav});
  for (const file of ['main.ts','lot57/look.ts','venues/sportsbar/main.ts'])
    assert.doesNotMatch(readFileSync('src/onfoot/'+file,'utf8'),/deviceClass\(/,file+' bypasses walkingPhone');
});
