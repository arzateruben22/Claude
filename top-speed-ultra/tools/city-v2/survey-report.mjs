import {area,bearing,clip,diff,dist,drive,hero,length,lines,round,xy} from './survey-source.mjs';
import {calibrated,corners,kerbOffsets,oldBox,rampGeometry,ring,roadsAgainstGame} from './survey-runtime.mjs';

const num=(x,places=2)=>Number.isFinite(x)?String(round(x,places)):'unknown';
const point=([x,z])=>num(x)+', '+num(z);
const table=(head,rows)=>['| '+head.join(' | ')+' |','|'+head.map(()=>' --- ').join('|')+'|',...rows.map(r=>'| '+r.join(' | ')+' |')].join('\n');
const m=n=>num(n,3);
const max=x=>Math.max(...x);
const roadName=r=>r.name.startsWith('South')?'Harbor':'Orangewood';
function width(g){
  if(!g.flare) return num(2*g.half);
  return num(2*g.flare[0])+' to '+num(2*g.flare[1])+' in '+g.flare[2]+' m';
}
export function compare(survey,roads,inventory,detail,lib) {
  const [j]=survey.junctions;
  const used=roads.filter(r=>survey.roads.some(g=>g.id===r.id));
  const runs=roadsAgainstGame(used,lib.graph),kerbs=rampGeometry(lib,j);
  const gaps=kerbOffsets(j.ramps,runs.map(r=>r.link));
  const controls=j.arms.map(a=>{
    const actual=calibrated(lib,a),{p,walk,line}=actual;
    const at=s=>{const q=p.sample(p.len-s);return [q.x,q.z];};
    const deltaWalk=dist(at(walk),a.cross.map(n=>n/10));
    const deltaLine=dist(at(line),a.control.map(n=>n/10));
    return {a,...actual,deltaWalk,deltaLine};
  });
  const lots=survey.lots.map(row=>{
    const item=inventory.find(i=>i.src===row.src),old=oldBox(drive.buildings[row.id]),q=ring(row);
    return {...item,old,q,oldError:corners(old,item.p),error:corners(q,item.p)};
  });
  return {survey,j,detail,inventory,used,runs,kerbs,gaps,controls,lots};
}
function storeys(r) {
  if(r.id===3868) return '3.31 + 3.18';
  if(r.id===3869) return '4.26 low fold';
  const clear=r.h/10-.65;
  if(r.n===1) return num(clear);
  return num(clear-3.1*(r.n-1))+' + '+(r.n-1)+' × 3.1';
}
const profile=r=>r.id===3869?'4.26 to 6.1 folded':r.id===3868?'6.49 to 7.8 hip':
  num(r.h/10-.65)+' deck, '+num(r.h/10)+' coping';
const markHeight=r=>r.heightSource==='lidar'?'M lidar':r.heightSource==='mapped'?'M mapped':'E';
const delta=(a,b)=>num(dist(a,b));
export function report(c) {
  const {survey,j,detail,inventory,used,runs,kerbs,gaps,controls,lots}=c;
  const shipped=new Set(lots.map(q=>q.src));
  const lidar=lots.filter(i=>i.b.lid), raw=j.nodes.map(n=>[n.x/10,n.z/10]);
  const peak=max(runs.map(r=>r.error));
  const walk=max(controls.map(o=>o.deltaWalk)),bar=max(controls.map(o=>o.deltaLine));
  const walkEdges=detail.walk.filter(w=>w.p.some(q=>clip(q)));
  const blocks=lots.map(({src,b,row:r,p,margin,sidewalk,carpark,door,oldError})=>{
    const span=[0,1].map(k=>p.map(q=>q[k])).map(q=>num(max(q)-Math.min(...q)));
    return [r.id+' / '+src,p.length+' / '+span.join(' × ')+' / '+num(area(p),1),
      num(r.h/10)+' '+markHeight(r),r.n+(b.f?' M':' E')+' / '+storeys(r),profile(r),
      num(margin)+' / '+num(sidewalk)+' / '+num(carpark),r.front+' / '+point(door),num(oldError)];
  });
  const links=survey.roads.map(g=>{
    const r=used.find(r=>r.id===g.id),t=g.terrain;
    const bearings=lines(r.p).map(pair=>bearing(...pair));
    const bend=max(bearings.slice(1).map((h,i)=>diff(h,bearings[i])).concat(0));
    return [g.id+' '+roadName(r),g.seg.join(', '),g.d,g.a+' / '+g.b+' / '+num(bend),
      (g.lanes<0?(-g.lanes)+' + '+(-g.lanes):g.lanes+' one-way')+' / '+width(g),g.mph??'unknown',
      t[0]+' to '+t.at(-1)+' / '+num(100*(t.at(-1)-t[0])/g.d),m(max(runs.filter(q=>q.id===g.id).map(q=>q.error)))];
  });
  const arms=controls.map(({a,p,mask,walk,line,deltaWalk,deltaLine,arm})=>{
    const mast=p.at(arm.mast.s,arm.mast.d);
    const moves=j.moves.find(q=>q.from===a.pathId);
    return [a.id+' / '+a.pathId,a.bearing+' / '+a.lanes,a.stripe+' / '+a.walk+' / '+num(walk),
      a.signal+' / '+a.stop+' / '+num(line,3),m(deltaWalk)+' / '+m(deltaLine),point([mast.x,mast.z]),
      mask?'shared left':'via divider',moves.to.map(t=>t.turn+' '+t.paths.join(' → ')).join(', ')];
  });
  const ramps=j.ramps.map((r,i)=>[point(r.point.map(x=>x/10)),r.radius+(r.fallback?' adjacent median':' walk fit'),
    m(gaps[i]),Number.isFinite(kerbs.ramps[i].error)?m(kerbs.ramps[i].error):'NO CUT']);
  const dimensions=c.survey.driveways.map(w=>{
    const source=detail.ways.find(g=>g.id===w.id),p=xy(w.p);
    return [w.id,source.sub??'service',point(p[0]),point(p.at(-1)),num(length(p)),w.cover?'mapped covered span':'unknown'];
  });
  const linesOut=[
'# Harbor field book, integration candidate',
'The overlays and measured runtime columns use the candidate game geometry. The reference is the supplied map data. Absolute field accuracy remains unverified.',
'South Harbor Boulevard at West Orangewood Avenue. First 300 m, x ±160 m and z ±150 m about ('+point([hero.x,hero.z])+'). The survey includes the cross street and a block of context either side. Partial lots keep their whole outlines. Later blocks and Diamond are outside this extract.',
'[Corridor overlay](overlay/harbor.svg) · [Junction overlay](overlay/orangewood.svg) · [Lots and errors](overlay/frontages.svg) · [Sources and credits](SOURCES.md)',
'**M = MEASURED** in a published map field or point, without an independent site visit. **D = DERIVED** by geometry, interpolation or inspection of the game. **E = ESTIMATED** design choice or proxy. Unknown means the source is silent. The letters in headers apply to every value below that header. Horizontal positions are east x, south z in metres, relative to 33.72° N, 117.83° W. North is 0°, bearings increase clockwise. All heights and distances use metres. IDs in these tables are zero-based local keys.',
'## Accuracy on this block',
table(['Quantity D','Count D','Largest discrepancy D','Acceptance','Comparison'],[
  ['Directed road centre',runs.length+' paths, '+runs.reduce((sum,q)=>sum+q.count,0)+' samples',m(peak)+' m',peak<=.5?'PASS ≤0.50 m':'FAIL >0.50 m','Game spline chords to Overture segments in both directions, ≤0.25 m spacing'],
  ['Lowered kerb lips',j.ramps.length+' markers',m(max(kerbs.ramps.map(r=>r.error)))+' m',kerbs.ramps.every(r=>r.error<=.75)?'PASS ≤0.75 m':'FAIL','Game concrete faces to mapped ramp markers only'],
  ['Lot contours',lots.length+' rings',m(max(lots.map(t=>t.error)))+' m','≤1.00 m','Generator inputs against outer rings, both directions'],
  ['Published lidar heights',lidar.length+' roofs',m(max(lidar.map(t=>Math.abs(t.row.h/10-t.b.h))))+' m','≤0.50 m','Generator inputs against the height field'],
  ['Zebra centres',4,m(walk)+' m','D','Paint to crossing points'],
  ['Stop stripe centres',4,m(bar)+' m','E','Paint to signal control points only'],
]),
'The old fitted boxes missed a corner or recess by up to '+m(max(lots.map(i=>i.oldError)))+' m. Ring fidelity describes the baked input to the architecture generator. It says nothing about roof overhangs, façades or whether every lot has been built. No absolute survey accuracy, full kerb trace, independently measured eaves or installed traffic plan has been proven.',
'## Roads and grades',
table(['Road D','City segments M','Length D','Start / end / peak bend ° D','Lanes / paved width E','mph M','Grid y endpoints / grade % D','Peak error D'],links),
'Lengths and elevations cover full map links. Error is clipped to the stated survey window. The east-west median link is 17. Road samples match directed city spans, including the reverse of each two-way link. A bend is the greatest change of bearing between successive source chords. The height grid is 60 m, quantised to 0.25 m. Grade is rise divided by link length. The runtime street surface still uses its continuous plane to preserve ramp joins.',
'Lane counts follow the drive importer’s road-class rule. Lane width is 3.60 E, shoulder allowance 0.60 E per side. The combined south approach splits, with the last 40 m of the narrowing end tapered in the game. No independent bike lane, parking lane, planting-strip or turn-lane dimensions are present. The standard game sidewalk is 2.80 E, distinct from the '+walkEdges.length+' mapped footway centre paths. The return treatment uses a 1.85 E apron, 2% E crossfall, 0.15 E upright kerb and a 0.62 E warning field.',
'## One junction, two median nodes',
'West node ('+point(raw[1])+') M and east node ('+point(raw[0])+') M are '+delta(...raw)+' m apart D with '+num(Math.abs(raw[0][1]-raw[1][1]))+' m z offset D. The residual centre median is '+j.median+' m E using game widths. Both nodes occur in observedSignals. Crossing angles D are '+j.angles.map(([a,b,h])=>a+' × '+b+' = '+h+'°').join(', ')+'.',
table(['Road / path D','Bearing D / lanes E','Crossing M / source offset D / game D','Control D / stop reference E / stripe centre D','Crossing / stripe errors D','Game mast x,z D','Arrow E','Movement paths D'],arms),
'Offsets are upstream from each approach end. The mapped point represents the traffic control. The physical pole and stop bar are inferred. Preserve 0.40 m E minimum clear space between paint edges. The stop stripe occupies 0.35 to 0.72 m downstream of the shared stop reference. The actual game uses 3.00 m E zebra paint, one simulated head per mast arm, no dedicated left phase and no separate pedestrian signal heads. The two axes alternate under a 36 s E cycle. Actual pole count, pedestrian controls, striping type and phase timing are unknown.',
'LaneGuides marks a shared inner left on each direct turn, with at least 28 m E of solid separator in the approach. A turn through the short median link has no direct approach arrow. There is no inferred exclusive bay. The path table lists simulated single turns and through movements. A U-turn via two successive lefts is outside that comparison. No local legal turn permissions are implied.',
table(['Ramp x,z M','Corner radius E','Road-edge gap D','Cut to marker D'],ramps),
'The radius estimate uses the median circumradius of adjacent short sidewalk chords, excluding the ramp spur. Where a corner has only one usable chord, the other three corners provide a fallback. The mesh shortens a tight axis to clear the playable road. The ramp remains at the recorded point. A driveable edge marks the lane envelope. Only the four ramp markers are mapped.',
'## Frontage inventory',
table(['Game / source ID D','Corners / x × z / area m² D','Height','Floors / floor heights E','Roof profile E','Road / walk / parking D','Front edge / entry x,z E','Old box error D'],blocks),
'The raw outline stays intact in the accuracy comparison. The build uses relative decimetres. Two fitted returns E protect mapped service lanes. Lot 5637 has a 1.00 m setback at vertex 0 by way 3777 and a recessed corner pier below the eave. Lot 2541 has a 0.90 m setback at vertices 2 and 3 by way 3803. All other plan vertices follow the source. Dimensions above are axis-aligned spans. Edge indices start at zero and follow the decoded outer ring. The setback columns give the shortest separation to the nominal game road edge, mapped sidewalk centre and nearest mapped parking polygon boundary. The latter does not establish parking in front. Closed courtyards and holes stay separate. The first two entries use the recessed diner door and the south motel office. Other entry points are mid-edge estimates, with orientation chosen for the frontage that faces a street.',
'The lowest folded surface and the motel ridge reflect the supplied design direction. Flat decks use a provisional 0.65 m E coping and estimated upper-floor spacing. Eave, ridge, plant size and parapet splits are not present in the source. HVAC placement and surface equipment are unknown on every row. The 24 selected lots include houses on the cross street and end parcels. The '+(inventory.length-shipped.size)+' other intersecting records appear below and in the corridor drawing as context. No game replacement is inferred for them.',
table(['Context source M','Game ID D','Corners / area m² D','Height','Floor count','Roof E','Road / walk / parking D','Likely entry E'],
inventory.filter(i=>!shipped.has(i.src)).map(({src,row:r,p,b,margin,sidewalk,carpark,door})=>[src,r.id??'none',p.length+' / '+num(area(p),1),num(r.h/10)+' '+markHeight(r),r.n+(b.f?' M':' E'),profile(r),num(margin)+' / '+num(sidewalk)+' / '+num(carpark),door?point(door):'unknown'])),
'## Service access and transit',
table(['Service segment M','Class M','Start M','End M','Length D','Cover M'],dimensions),
'These whole service spans touch a mapped game link. The endpoint order is the source order. The covered passage on 1457 goes through the motel west wing. Unmapped markings and private access rights are unknown. The compact file retains intermediate vertices and any fractionally covered portions. The '+detail.parking.length+' mapped parking polygon boundaries are context only. Mapped bus stops M, including nearby distinct source records, are '+survey.bus.map(q=>'('+point(q.map(x=>x/10))+')').join(', ')+'.',
'## Reproduce',
'Use the integration candidate with the calibrated StreetGraph, Signals and HarborCorners code. On the stock build the marker and calibration tests fail. From top-speed-ultra run `node tools/city-v2/survey.mjs` to rebuild the JSON, this report and all three overlays. Use `--check` for a byte comparison without writing. The current game graph, paint and concrete are loaded with the existing full-town test switch. Shipping remains closed by default. Run `node tests/city-v2-survey.mjs` and `node tests/city-v2-junctions.mjs`. In-memory negative checks use `--break-corner` and `--break-angle` respectively. Neither writes the sources.',
  ];
  return linesOut.join('\n\n')+'\n';
}
