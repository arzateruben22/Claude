// CPU-only. No build or browser required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { venueRatio } from '../src/onfoot/engine/venue-resolution.ts';

for (const [venue,limit] of [['stoppage',500000], ['lot57',720000]]) {
  test(venue+' preserves desktop, HD, Retro, DPR 1 and native-sized targets', () => {
    for (const q of ['hd','low']) assert.equal(venueRatio(venue,q,true,393,852,2),2);
    assert.equal(venueRatio(venue,'ultra',false,393,852,2),2);
    assert.equal(venueRatio(venue,'ultra',true,1440,810,2),2);
    assert.equal(venueRatio(venue,'ultra',true,375,812,1),1);
    assert.equal(venueRatio(venue,'ultra',true,320,480,1.5),1.5);
  });
  test(venue+' caps the phone scene at the same area in both orientations', () => {
    for (const [w,h] of [[393,852],[375,812],[430,932]]) {
      const r=venueRatio(venue,'ultra',true,w,h,2);
      assert.equal(venueRatio(venue,'ultra',true,h,w,2),r);
      const pixels=Math.floor(w*r)*Math.floor(h*r);
      assert.ok(r>1 && r<2 && pixels<=limit && pixels>limit*.99, String(pixels));
    }
  });
}
