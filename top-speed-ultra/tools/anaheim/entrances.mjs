// Offline only. Join an incoming drive edge and a directed motorway link by
// the SAME Overture connector in the SAME slice, then check the baked ramps.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { gridEntrances } from './grid-ramps.mjs';

const file = name => new URL('../../src/data/anaheim/'+name+'.json',import.meta.url);
const read = name => JSON.parse(readFileSync(file(name)));
const slices = ['slice','sportsbar-slice','resort-slice','downtown-slice','streets-city'];
const angle = (a,b) => Math.acos(Math.cos(a-b))*180/Math.PI;
function unpack(raw) {
  const points = [];
  for (let i=0,x=0,z=0; i<raw.length; i+=2) points.push([x+=raw[i],z+=raw[i+1]]);
  return points;
}

export async function network() {
  const result = await build({
    entryPoints:[fileURLToPath(new URL('../../src/game/world/Network.ts',import.meta.url))],
    platform:'node', format:'esm', bundle:true, write:false,
  });
  const {Network} = await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
  return Network.load();
}

// Link IDs and vertex indices are local to the source file. Only admit a
// classed motorway link at its upstream end. No guessing at a nearby overpass.
export function connectors(data) {
  const nodes = unpack(data.conn), junctions = new Map();
  for (const [index,s] of data.seg.entries()) {
    if (!s.k || s.uc) continue;
    const cls = (data.dict.seg ?? data.dict.cls)[s.c];
    // The city extract omits subclass. Its candidate must also be an
    // upstream endpoint of a baked one-way ramp into a labelled mainline.
    const ramp = cls==='motorway' && (data.dict.cls || data.dict.sub[s.s]==='link') && Math.abs(s.ow)===1;
    if (!ramp && !['primary','secondary','tertiary'].includes(cls)) continue;
    const line = unpack(s.p);
    for (let i=0; i<s.k.length; i+=2) {
      const v = s.k[i], id = s.k[i+1], [x,z] = nodes[id];
      if (line[v][0]!==x || line[v][1]!==z) continue;
      if (!junctions.has(id)) junctions.set(id,{id,x,z,ramps:[],streets:[]});
      const {ramps,streets} = junctions.get(id);
      if (ramp) {
        if (v !== (s.ow===1 ? 0 : line.length-1)) continue;
        const [u,w] = line[v+s.ow];
        if (u!==x || w!==z) ramps.push({index,h:Math.atan2(u-x,w-z)});
      } else {
        for (const step of s.ow ? [s.ow] : [1,-1]) {
          const prev = line[v-step];
          if (prev) streets.push({index,prev});
        }
      }
    }
  }
  return [...junctions.values()].filter(node=>node.ramps.length && node.streets.length);
}

function mainline(p) {
  const chain = [];
  while (p && !chain.includes(p.id)) {
    chain.push(p.id);
    if (p.main) return chain;
    p = p.next;
  }
}

export function audit(net) {
  const {roads} = read('drive'), incoming = new Map();
  for (const [road,line] of roads.entries()) {
    for (const step of line[1]<0 ? [2,-2] : [2]) {
      for (let i=step===2 ? 4 : line.length-4; i>=2 && i<line.length; i+=step) {
        const key = [line[i],line[i+1]].join();
        if (!incoming.has(key)) incoming.set(key,[]);
        incoming.get(key).push({road,reverse:step<0,prev:[line[i-step],line[i-step+1]]});
      }
    }
  }
  const entrances = {}, evidence = [];
  for (const source of slices) {
    const data = read(source);
    assert.deepEqual(data.origin,net.origin);
    assert.match(data.units,/^decimetres; x east, z south.*delta-coded/);
    assert.match(data.attribution,/Overture Maps Foundation .*OpenStreetMap.*ODbL/);
    if (source==='streets-city') assert.match(data.attribution,/OpenStreetMap contributors \(ODbL 1.0\)/);
    else for (const field of ['segment','connector']) {
      const licences = Object.keys(data.licences[field]);
      assert(licences.length && licences.every(s=>s.endsWith(' | ODbL-1.0')));
    }
    for (const {id,x,z,ramps,streets} of connectors(data)) {
      for (const {road,reverse,prev} of incoming.get([x,z].join()) ?? []) {
        const street = streets.find(s=>s.prev[0]===prev[0] && s.prev[1]===prev[1]);
        if (!street) continue;
        const h = Math.atan2(x-prev[0],z-prev[1]);
        for (const p of net.paths) {
          if (p.main || p.prev || p.inc.length || entrances[p.id] || !p.label || p.end<55) continue;
          if (Math.round(10*p.xs[0])!==x || Math.round(10*p.zs[0])!==z) continue;
          const ramp = ramps.find(r=>angle(r.h,p.hs[0])<4);
          if (!ramp || angle(h,p.hs[0])>90) continue;
          const chain = mainline(p);
          if (!chain || net.paths[chain.at(-1)].label!==p.label) continue;
          entrances[p.id] = [x,z,0]; // decimetres, then start station in metres
          evidence.push({path:p.id,destination:p.label,source,connector:id,street:street.index,link:ramp.index,road,reverse,chain});
        }
      }
    }
  }
  // Independent connector and heading checks also cover the through ramps.
  for (const {point,...row} of gridEntrances(read('streets-city'),roads,net)) {
    if (entrances[row.path]) assert.deepEqual(entrances[row.path],point);
    else {
      entrances[row.path]=point;
      evidence.push(row);
    }
  }
  return {entrances,evidence:evidence.sort((a,b)=>a.path-b.path)};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {entrances,evidence} = audit(await network());
  assert(evidence.length, 'No entrances');
  if (process.argv.includes('--write')) writeFileSync(file('drive-entrances'),JSON.stringify(entrances)+'\n');
  else assert.deepEqual(read('drive-entrances'),entrances,'Run node tools/anaheim/entrances.mjs --write');
  for (const entry of evidence) console.log(JSON.stringify(entry));
}
