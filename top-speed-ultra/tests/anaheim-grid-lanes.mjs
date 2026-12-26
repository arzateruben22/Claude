// CPU only. Validate the estimated through lanes against the Overture extracts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { widened } from '../tools/anaheim/boulevards.mjs';
import { createHash } from 'node:crypto';

const read=name=>JSON.parse(readFileSync('src/data/anaheim/'+name+'.json','utf8'));
const city=read('streets-city'), {roads,names,boulevards}=read('drive');
const normalize=s=>(s||'').replace(/^(North|South|East|West) /,'');
// Number of graph links with 1, 2, 3 or 4 through lanes per direction.
// The short single-lane connectors at Anaheim Boulevard remain in the count.
const expected={
  'La Palma Avenue':[0,0,180,0],
  'Lincoln Avenue':[0,0,147,0],
  'Ball Road':[0,0,93,0],
  'Katella Avenue':[0,0,82,15],
  'Orangewood Avenue':[0,37,13,0],
  'Euclid Street':[0,0,55,0],
  'Brookhurst Street':[0,0,54,0],
  'Harbor Boulevard':[0,0,73,0],
  'Anaheim Boulevard':[8,53,13,0],
  'State College Boulevard':[0,0,70,11],
};
test('release has no authoritative lane counts or widths on these streets',()=>{
  assert.match(city.lanes,/no lane counts/);
  for(const layer of [city,read('slice'),read('resort-slice'),read('sportsbar-slice'),read('downtown-slice')]) {
    for(const s of layer.seg) if(expected[normalize(layer.dict.name[s.n])]) {
      assert(!s.w && !s.lanes,'new width or lane tag available, replace the inference');
    }
  }
});

// 368600a6 before the extension. Include the sign of each count so an
// accidental one-way conversion cannot satisfy a lane-count snapshot.
test('all 971 pre-grid widths and directions plus exact venue overrides',()=>{
  // Preserve the pre-grid digest. Undo only verified, one-lane game additions
  // for this comparison, and reject any other change, including direction.
  assert.deepEqual(boulevards,[...widened.keys()]);
  assert.equal(boulevards.length,68);
  const legacy=roads.slice(0,971).map(r=>r[1]);
  for(const [id,{name,before,after}] of widened) {
    assert(id>=0 && id<legacy.length);
    assert.equal(names[roads[id][0]],name);
    assert.equal(after,before+Math.sign(before));
    assert.equal(legacy[id],after,name+' link '+id);
    legacy[id]=before;
  }
  assert.equal(createHash('sha256').update(JSON.stringify(legacy)).digest('hex'),
    '5bb31f37ad4f988e1376d9edcebce75d9975294f143b937a3f4ed1d6070e05b1');
});
for(const [name,counts] of Object.entries(expected)) test(name+' through lanes per direction',()=>{
  const tally=[0,0,0,0];
  for(const [id,r] of roads.entries()) {
    if(normalize(names[r[0]])!==name) continue;
    const lanes=Math.abs(widened.get(id)?.before ?? r[1]);
    assert(Number.isInteger(lanes) && lanes>=1 && lanes<=3, 'no four-lane estimates');
    const connector=name==='Anaheim Boulevard' && lanes===1;
    if(!connector) assert.equal(lanes,['Anaheim Boulevard','Orangewood Avenue'].includes(name)?2:3);
    tally[Math.abs(r[1])-1]++;
  }
  assert.deepEqual(tally,counts);
});
