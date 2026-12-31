// From top-speed-ultra after npm run build: node tools/city-v2/baseline.mjs
// --set=node|web|regression|all|probe, --game=path, --out=path, --root=frozen-tree,
// --only=anaheim-graph,anaheim-frontage, --skip-finished. Each command keeps
// stdout, stderr and its actual exit code, including on an unsuccessful run.
import {spawn} from 'node:child_process';
import {closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createHash} from 'node:crypto';
const option = (name, fallback) =>
  process.argv.find(v => v.startsWith('--' + name + '='))?.slice(name.length + 3) ?? fallback;
const root = resolve(option('root', '.'));
const output = resolve(option('out','tests/out/city-v2/baseline'));
const suite = option('set','all');
const game = resolve(option('game',join(root,'dist/top-speed-ultra.html')));
const selected = option('only','').split(',').filter(Boolean);
const resume = process.argv.includes('--skip-finished');
const web = new Set(('approach budget card drivethrough entries grid-drive moving neon overlap-budget ' +
  'park people pursuit rear-views return spectacle street visibility').split(' ').map(k=>'anaheim-'+k));
// Already set by the common game opener, the park test or the regression suite.
// The others instantiate their own browser pages without a street override.
const ownPages = new Set(('budget card drivethrough grid-drive moving neon overlap-budget spectacle street')
  .split(' ').map(k=>'anaheim-'+k));
const groups = ['venues-map','venues','venues-trips','cops-robbers','economy-venue','economy-lot57','economy-phone','cast-venues','cast-pack-venues','boot'];
const node = readdirSync(join(root,'tests')).filter(f=>/^anaheim-.*\.mjs$/.test(f))
  .map(f=>f.slice(0,-4)).filter(f=>!web.has(f)).sort();
const tests = {node:['streets-closed', ...node], web:['phone-budget', ...web],
  regression: groups.map(g=>'regression-'+g)};
if (suite === 'probe') {
  // Standalone diagnosis. Use the same --import flag as a failed Node run
  // to compare the exact same street starts with the full town.
  await probe();
  process.exit(0);
}
if (suite !== 'all' && !tests[suite]) throw Error('Unknown suite ' + suite);
// The owner paused this separate mode. Keep the outstanding regression
// visible in --status and runnable explicitly once work resumes.
const report = process.argv.includes('--status');
const plan = (suite === 'all' ? Object.values(tests).flat() : tests[suite])
  .filter(n=>selected.length ? selected.includes(n) : report || n !== 'regression-cops-robbers');
if (!plan.length || selected.some(n=>!plan.includes(n))) throw Error('Empty or invalid test selection');
if (process.argv.includes('--status')) {
  for (const [kind, cases] of Object.entries(tests)) {
    const rows = new Map();
    for (const name of cases.filter(n=>plan.includes(n))) {
      const result = (mode,folder = output) => {
        const path = join(folder,mode,name);
        if (!existsSync(path+'.rc')) return existsSync(path+'.log') ? 'INCOMPLETE' : 'NOT RUN';
        return readFileSync(path+'.rc','utf8').trim() === '0' ? 'PASS' : 'FAIL';
      };
      const plain = result('plain'), open = result('open');
      const retry = result('plain',join(output,'retry'));
      const status = plain + (open === 'NOT RUN' ? '' : ' / ' + open + ' open') +
        (retry === 'NOT RUN' ? '' : ' / ' + retry + ' retry');
      if (!rows.has(status)) rows.set(status,[]);
      rows.get(status).push(name.replace(/^(anaheim-|regression-)/,''));
    }
    for (const [label,names] of rows) console.log('|',kind,'|',label,'|',names.length,'|',names.join(', '),'|');
  }
  process.exit(0);
}
const browser = plan.some(n=>web.has(n)||n==='phone-budget'||n.startsWith('regression-'));
if(browser)console.log('Game SHA256',createHash('sha256').update(readFileSync(game)).digest('hex'));
const opts = {cwd:root,env:{...process.env,GAME_HTML:game}};
let errors = 0;
async function run(name, mode = 'plain') {
  const dir = join(output,mode), out = join(dir,name);
  mkdirSync(dir,{recursive:true});
  if(resume && existsSync(out+'.rc') && existsSync(out+'.log')) {
    const code=+readFileSync(out+'.rc','utf8');
    console.log('recorded',mode,name,code);
    return code;
  }
  const args = [];
  if (mode === 'open') {
    args.push('--import=data:text/javascript,globalThis.__allStreets=true');
    if (ownPages.has(name)) {
      const script = 'import {chromium} from ' + JSON.stringify(import.meta.resolve('playwright')) +
        ';(' + withOpenStreets.toString() + ')(chromium);';
      args.push('--import=data:text/javascript,' + encodeURIComponent(script));
    }
  }
  if (name === 'anaheim-activities') args.push('--experimental-transform-types','--test');
  if (name.startsWith('regression-')) args.push('tests/regression.mjs','--only='+name.slice(11));
  else {
    args.push('tests/'+name+'.mjs');
    if ((web.has(name) && !['anaheim-card','anaheim-people'].includes(name)) || name === 'phone-budget') args.push(game);
    if (name === 'anaheim-moving' || name === 'anaheim-pursuit') args.push('city-v2');
  }
  const start = Date.now();
  console.log(new Date().toISOString(),mode,'node',...args);
  const fd = openSync(out+'.log','w');
  const child = spawn(process.execPath,args,{...opts,stdio:['ignore',fd,fd]});
  closeSync(fd);
  const {code,signal}=await new Promise((done,reject)=>{
    child.on('error',reject);
    child.on('close',(code,signal)=>done({code,signal}));
  });
  const ms=Date.now()-start;
  writeFileSync(out+'.json',JSON.stringify({args,code,signal,ms},null,2)+'\n');
  writeFileSync(out+'.rc',String(code??1)+'\n');
  console.log(mode,name,code===0?'PASS':'FAIL',signal??code,ms+'ms');
  return code??1;
}
for(const name of plan){
  const code=await run(name);
  if(code)errors++;
  // Re-run failures that do not opt in to the full town. Keep the original
  // result and never override the release check or the phone measurement.
  if(code && (node.includes(name) || ownPages.has(name))) await run(name,'open');
}
if(errors) process.exitCode=1;

// Diagnostic child only. The card uses page.setContent in a blank page, so
// an HTML wrapper would miss it. Attach the same flag before any navigation,
// leaving the browser options, test body and assertions unchanged.
function withOpenStreets(chromium) {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async options=>{
    const browser = await launch(options);
    const createContext = browser.newContext.bind(browser);
    browser.newContext = async settings=>{
      const context = await createContext(settings);
      await context.addInitScript(()=>{window.__allStreets=true;});
      return context;
    };
    return browser;
  };
}

// Statically bundled as in the original Anaheim tests. Keep this independent
// of their test result and exit codes. No files or game settings are written.
async function probe() {
  const {build} = await import('esbuild');
  const bundle = await build({
    stdin: { resolveDir:root, contents:`
      export {District} from './src/game/anaheim/District';
      export {Network} from './src/game/world/Network';
      export {CITY_STARTS} from './src/game/settings';
      export {CarPhysics} from './src/game/vehicle/Physics';
      export {LocalTraffic} from './src/game/anaheim/LocalTraffic';
      export {tile,streetMaterial} from './src/game/anaheim/StreetMesh';
      export {TILE,key} from './src/game/anaheim/StreetGraph';
      export {shineOf,SHINE_CAP} from './src/game/anaheim/Shine';` },
    platform:'node', format:'esm', bundle:true, write:false, define:{'import.meta.env':'{}'},
    plugins:[{ name:'drive', setup(b) {
      b.onLoad({filter:/drive\.json$/}, ({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
    } }],
  });
  const {District,Network,CITY_STARTS,CarPhysics,LocalTraffic,tile,streetMaterial,TILE,key,shineOf,SHINE_CAP} =
    await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

  // anaheim-graph chooses the first two starts, which differ across modes.
  // Repeat the same 12 second drive from Vega in each configuration.
  const city = new District(), graph = city.graph;
  const start = CITY_STARTS.find(a=>a.label.includes('Vega'));
  const dt = 1/120, controls = {steer:0,throttle:.16,brake:0,handbrake:false};
  const drive = new CarPhysics();
  let {path,s,lane} = city.start(start);
  drive.placeAt(path,s,path.laneCenter(lane),10);
  for(let i=0;i<1440;i++){
    drive.step(dt,controls,path,graph);
    const next = graph.locate(drive.x,drive.z,drive.psi,path);
    path = next.path;
    drive.s = next.s;
    drive.d = next.d;
  }
  const travel = Math.hypot(drive.x-start.x,drive.z-start.z);

  // The four traffic spawn positions in anaheim-driveways.
  const parking = [[-7869,-8692],[-7864.4,-8451.3],[-7886.3,-9884.6],[-7914.8,-9109.5]].map(([x,z])=>{
    const cars = [], traffic = new LocalTraffic(graph);
    traffic.step(dt,0,cars,x,z,3);
    const movements = cars.map(c=>traffic.drives.moving.get(c)).filter(Boolean);
    return {x,z,turns:movements.length,exits:movements.filter(t=>t.leaving).length};
  });
  const diagnostics = {starts:CITY_STARTS.length, start:start.label, travel, impacts:drive.impacts.length, parking};

  // Only windows containing a gate can change if we omit the gate meshes.
  const gated = new Set(graph.gates.map(({road,s})=>{
    const {x,z} = road.path().at(s,0);
    return key(x,z);
  }));
  if (gated.size) {
    const material = streetMaterial({value:0},{value:false});
    const around = id=>Array.from({length:25},(_,i)=>id+Math.floor(i/5)-2+1000*(i%5-2));
    const cells = new Set([...graph.cells.keys(),...graph.lots.keys()]);
    const windows = [...new Set([...gated].flatMap(around))].filter(id=>cells.has(id));
    const counts = new Map();
    function faces(id) {
      const j = Math.round(id/1000), i = id-j*1000;
      const mesh = tile(graph,i*TILE,j*TILE,material,[]);
      const n = shineOf(mesh.geometry).n;
      mesh.geometry.dispose();
      return n;
    }
    for (const id of new Set(windows.flatMap(around))) {
      if (!cells.has(id)) continue;
      const count = faces(id);
      let without = count;
      if (gated.has(id)) {
        const gates = graph.gates;
        graph.gates = [];
        try { without = faces(id); } finally { graph.gates = gates; }
      }
      counts.set(id,[count,without]);
    }
    const samples = windows.map(id=>{
      let n = 0, m = 0;
      for (const k of around(id)) {
        const [a,b] = counts.get(k) ?? [0,0];
        n += a; m += b;
      }
      return {id,faces:n,withoutGateMesh:m,difference:n-m,
        roads:[...new Set((graph.cells.get(id)??[]).map(r=>r.label))]};
    }).sort((a,b)=>b.faces-a.faces);
    diagnostics.mirror = {gates:graph.gates.length,gateCells:gated.size,examined:samples.length,
      over:samples.filter(w=>w.faces>SHINE_CAP).length,
      highestWithoutGateMeshes:Math.max(...samples.map(w=>w.withoutGateMesh)),peak:samples[0]};
    material.dispose();
  }
  city.dispose();

  // The directional terminal where anaheim-turnarounds reported an impact.
  const district = new District(undefined,undefined,await Network.load()), g = district.graph;
  const [source,turn] = [...g.returns.entries()].find(([path])=>path.id===-1845);
  const road = g.links.find(r=>r.path()===source || (r.twoWay && r.path(true)===source));
  diagnostics.turnaround = {id:source.id,label:source.label,closed:road.closed,runs:[]};
  for (const speed of [14,25]) for (const offset of new Set([turn.start,source.laneCenter(source.lanes-1)])) {
    const car = new CarPhysics();
    let path = source, complete = false, tick = 0;
    car.placeAt(path,path.len-Math.min(path.len*.4,8),offset,speed);
    for (;tick<1680;tick++) {
      car.step(dt,{...controls,throttle:.14},path,g);
      const next = g.guideReturn(car,path,dt) ?? g.locate(car.x,car.z,car.psi,path);
      path = next.path;
      car.s = next.s;
      car.d = next.d;
      if (car.impacts.length) break;
      if (path===turn.target && car.s>Math.min(2,path.len*.3)) { complete = true; break; }
    }
    diagnostics.turnaround.runs.push({speed,offset,complete,tick,impacts:car.impacts.length});
  }
  district.dispose();
  console.log(JSON.stringify(diagnostics,null,2));
}
