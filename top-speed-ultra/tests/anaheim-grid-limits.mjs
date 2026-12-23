// node tests/anaheim-grid-limits.mjs — offline data checks. No renderer or build needed.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { speedLimit, trafficSignals, observedSignals } from '../tools/anaheim/speed-limits.mjs';

const data = id => JSON.parse(readFileSync(new URL('../src/data/anaheim/' + id + '.json', import.meta.url)));

test('source speeds stay with the named road and its mapped carriageway', () => {
  for (const [name, mph, a, b] of [
    ['West Katella Avenue',30,[-78909,-92231],[-79093,-92232]],
    ['East Katella Avenue',35,[-48969,-94855],[-48879,-94892]],
    ['East Ball Road',40,[-72216,-108387],[-72036,-108383]],
    ['South State College Boulevard',40,[-54713,-84198],[-54712,-84431]],
    ['South Harbor Boulevard',40,[-78701,-80611],[-78704,-80711]],
    ['North Anaheim Boulevard',30,[-78965,-132556],[-79049,-132854]],
    ['West Lincoln Avenue',30,[-78062,-128991],[-78208,-128934]],
    ['East Orangewood Avenue',40,[-50316,-84188],[-50147,-84186]],
  ]) {
    assert.equal(speedLimit([a,b], name), mph, name);
    assert.equal(speedLimit([b,a], name), mph, name);
    assert.equal(speedLimit([a,b], 'South Euclid Street'), undefined);
    assert.equal(speedLimit([a,b,[0,0]], name), undefined);
  }
  const name='East Orangewood Avenue';
  assert.equal(speedLimit([[-50316,-84188],[-50230,-84187]],name),40); // split inside a source line
  assert.equal(speedLimit([[-50316,-84148],[-50147,-84146]],name),undefined); // 4 m parallel
});

test('signal positions are deduplicated OSM traffic_signals, never crossings or power poles', () => {
  const source=new Set();
  for (const file of ['slice','sportsbar-slice','resort-slice','downtown-slice']) {
    const {infra_pts:p,dict,licences}=data(file);
    assert.deepEqual(Object.keys(licences.infrastructure), ['OpenStreetMap | ODbL-1.0']);
    const code=dict.infra.indexOf('transportation:traffic_signals');
    for (let i=0;i<p.length;i+=3) if (p[i]===code) source.add(p[i+1]+','+p[i+2]);
  }
  assert.equal(source.size,273);
  assert.equal(trafficSignals.length,source.size);
  assert.deepEqual(new Set(trafficSignals.map(p=>p.join())),source);
});

test('observations resolve to a crossing or an incident stop line, never a nearby street', () => {
  const [x,z]=trafficSignals[0], key=(x,z)=>x+1_000_000*z;
  const crossing=(a,b)=>[[1,-1,a,b,a-400,b],[1,-1,a,b,a+400,b],[2,-1,a,b,a,b+400]];
  const names=['','North test','South test'];
  assert.deepEqual(observedSignals(crossing(x,z),names),[key(x,z)]);
  assert.deepEqual(observedSignals(crossing(x-180,z),names),[key(x-180,z)]);
  assert.deepEqual(observedSignals(crossing(x-180,z+48),names),[]); // off both approaches
  assert.deepEqual(observedSignals(crossing(x-260,z),names),[]); // outside 25 m
  assert.deepEqual(observedSignals(crossing(x,z).slice(0,2),names),[]); // no junction
  assert.deepEqual(observedSignals([...crossing(x,z),...crossing(x+120,z)],names),[key(x,z)]);
});

test('offline street data contains exactly the surveyed limits and signal joins, plus ODbL attribution', () => {
  const {roads,names,observedSignals:ids,speedLimits,attribution}=data('drive');
  assert.match(attribution,/Overture.*OpenStreetMap.*ODbL/);
  const expected={};
  for (const [id,road] of roads.entries()) {
    const points=[];
    for (let i=2;i<road.length;i+=2) points.push(road.slice(i,i+2));
    const speed=speedLimit(points,names[road[0]]);
    if (speed!==undefined) expected[id]=speed;
  }
  assert.deepEqual(speedLimits,expected);
  assert.deepEqual(ids,observedSignals(roads,names));
  const exact=ids.filter(id=>trafficSignals.some(([x,z])=>x+z*1_000_000===id)).length;
  console.log(Object.keys(expected).length,'of',roads.length,'links with covered speeds,',ids.length,
    'signal junctions,',exact,'exact connectors,',ids.length-exact,'on an approach,',trafficSignals.length,'source signal points');
});
