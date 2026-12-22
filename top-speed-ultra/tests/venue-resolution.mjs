// CPU-only. No build or browser required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { venueBuffers, venueRatio } from '../src/onfoot/engine/venue-resolution.ts';

for (const venue of ['stoppage','lot57']) {
  test(venue+' keeps handset AA and sun quality and avoids 4x HDR on capped iPads', () => {
    // Both venues pass their preset's maxPR 2 into venueRatio.
    const buffers = (w,h,dpr,phone=true) => venueBuffers(venue,phone,w,h,venueRatio(venue,'ultra',phone,w,h,Math.min(2,dpr)));
    assert.deepEqual(buffers(375,812,1),{screenAA:false,shadowLimit:2048});
    assert.deepEqual(buffers(1440,810,2,false),{screenAA:false,shadowLimit:4096});
    for (const [w,h] of [[375,812],[393,852],[852,393]]) {
      assert.deepEqual(buffers(w,h,3),{screenAA:venue==='stoppage',shadowLimit:2048});
    }
    for (const [w,h] of [[430,932],[440,956],[820,1180],[1024,1366]]) {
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
    for (const [w,h] of [[393,852],[375,812],[430,932],[440,956],[820,1180],[1024,1366]]) {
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
