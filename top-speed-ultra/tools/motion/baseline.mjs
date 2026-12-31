// Node 24. From top-speed-ultra on a checkout with dependencies and Chromium:
// node tools/motion/baseline.mjs --prepare --game=dist/top-speed-ultra.html
// node tools/motion/baseline.mjs --status
// node tools/motion/baseline.mjs --resume
// node tools/motion/baseline.mjs --diagnostic   # separate Node resolution check
// For the next committed revision use a fresh --label=after --rev=<sha>.
// The archive protects long measurements from subsequent edits. All test
// outputs, including screenshots with legacy hard-coded paths, stay ignored.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {openSync,closeSync,copyFileSync,existsSync,mkdirSync,readFileSync,symlinkSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

const string={type:'string'}, bool={type:'boolean'};
const {values:v}=parseArgs({options:{
  rev:string, label:string, game:string, prepare:bool, status:bool, resume:bool, only:string, retry:bool, diagnostic:bool
}});
const source='55addddc679ca500d1060b7f3c93c81a285117d2';
const root=fileURLToPath(new URL('../..',import.meta.url)), label=v.label??'base';
assert(/^[a-z0-9][a-z0-9-]*$/.test(label)&&!label.startsWith('frozen'));
const rev=v.rev??source;
assert(/^[a-f0-9]{40}$/.test(rev));
if(label==='base') assert.equal(rev,source);
const out=join(root,'tests/out/motion'), logs=join(out,label);
const copy=join(out,label==='base'?'frozen':'frozen-'+label);
const file=join(copy,'dist/top-speed-ultra.html'), lock=join(copy,'revision.json');
const sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const read=f=>readFileSync(f,'utf8');
const run=(bin,args,opt={})=>execFileSync(bin,args,{cwd:root,stdio:'inherit',...opt});
if(v.prepare){
  assert(v.game,'Use the matching npm run build output with --game=<single-file page>');
  const game=resolve(v.game);
  assert(existsSync(game)&&!existsSync(copy),'Provide the production page and a fresh label');
  const from=sha(game);
  mkdirSync(logs,{recursive:true});
  mkdirSync(copy);
  // Only the extracted tree is needed. Avoid retaining an additional
  // uncompressed tar alongside each set of generated venue recordings.
  const archive=run('git',['archive',rev,'src','tests','scripts','ios-app/fonts','public','package.json',
    'package-lock.json','index.html','vite.config.ts','tsconfig.json','tsconfig.game.json',
    'control/gfx/onfoot-animation-2026-12-07/scripts','control/gfx/freeway-pass4/scripts'],
    {stdio:['ignore','pipe','inherit'],maxBuffer:256*1024*1024});
  run('tar',['-xf','-','-C',copy],{input:archive,stdio:['pipe','inherit','inherit']});
  symlinkSync(join(root,'node_modules'),join(copy,'node_modules'));
  // Read-only import used by the original Luna ledger test. No server runs.
  symlinkSync(join(root,'server'),join(copy,'server'));
  mkdirSync(join(copy,'dist'));
  copyFileSync(game,file);
  writeFileSync(lock,JSON.stringify({rev,sha256:from,node:process.version},null,2)+'\n');
}
const pinned=JSON.parse(read(lock));
assert.equal(pinned.rev,rev);
assert.equal(sha(file),pinned.sha256,'Saved game differs');
assert.equal(sha(join(root,'package-lock.json')),sha(join(copy,'package-lock.json')),'Dependency drift');
const queue=[], strip=['--experimental-strip-types','--no-warnings'];
const add=(name,args,env={})=>queue.push({name,args,env});
const script=(name,args=[],env={})=>add(name,[...strip,'tests/'+name+'.mjs',...args],env);
const vite=(name,config,env)=>add(name,['node_modules/vite/bin/vite.js','build','--config',config],env);
vite('build-studio','control/gfx/onfoot-animation-2026-12-07/scripts/vite.studio.config.ts',
  {STUDIO_OUT:join(copy,'tests/out/studio')});
for(const name of ['onfoot-motion','onfoot-walkers','probe-motion','sportsbar-crowd'])script(name);
add('luna-cases',[...strip,'--test','tests/luna-cases.mjs']);
for(const name of ['luna-markup','luna-figure','luna-seated-skirt'])script(name);
for(const state of ['on','off'])add('luna-cases-'+state,
  ['--import','./tests/luna-on.mjs',...strip,'--test','tests/luna-cases.mjs'],{LUNA_SWITCH:state});
vite('build-lot57','src/onfoot/vite.config.ts');
vite('build-vv','src/onfoot/vite.sportsbar.config.ts');
script('onfoot-stride-strip',['dist','tests/out/stride']);
script('cast-perf',['--profile=phone','--seconds=120','--tag='+label]);
script('onfoot-talkwalk',['dist','after','all']); // "before" skips the layout assertions.
for(const state of ['on','off']) add('luna-build-'+state,
  ['tests/luna-build.mjs','tests/out/'+state,...(state==='off'?['--off']:[])]);
const on=join(copy,'tests/out/on/dist/top-speed-ultra.html'), off=join(copy,'tests/out/off/dist/top-speed-ultra.html');
script('luna-menu',[],{LUNA_HTML:on,LUNA_OFF_HTML:off});
script('luna-game-shoot',[],{GAME_HTML:on});
script('luna-memory',[],{GAME_HTML:on});
script('walk-light');
if(v.diagnostic){
  // The stock bridge imports ../platform. Resolve this one path to the
  // existing file as the bundler does, without changing the test or source.
  queue.length=0;
  const resolver="import{registerHooks}from'node:module';registerHooks({resolve(i,c,n){return n(i==='../platform'&&c.parentURL?.endsWith('/src/ultra/bridge.ts')?'../platform.ts':i,c)}})";
  const hook='data:text/javascript,'+encodeURIComponent(resolver);
  add('resolve-luna-shipped',['--import',hook,...strip,'--test','tests/luna-cases.mjs']);
  for(const state of ['on','off'])add('resolve-luna-'+state,
    ['--import',hook,'--import','./tests/luna-on.mjs',...strip,'--test','tests/luna-cases.mjs'],{LUNA_SWITCH:state});
}
const selected=v.only?.split(',')??queue.map(t=>t.name);
assert(selected.length>0 && selected.every(n=>queue.some(t=>t.name===n)),'Unknown test');
const result=n=>join(logs,n+'.json');
// The first studio and CPU runs began before this queue. They used the
// same source revision and write each command's actual exit status here.
const summary=join(logs,'summary.txt');
const early=label==='base'&&existsSync(summary)?new Map(read(summary).trim().split('\n').map(s=>{
  const [key,code]=s.trim().split(/\s+/);
  return [key,{status:code==='0'?'PASS':'FAIL',code:Number(code),log:(key==='build-studio'?'studio':key)+'.log',attempt:1,rev}];
})):new Map();
let failed=0;
for(const {name,args,env} of queue){
  if(!selected.includes(name)) continue;
  const record=result(name);
  const last=existsSync(record)?JSON.parse(read(record)):early.get(name);
  if(last)assert.equal(last.rev,rev);
  if(last?.status==='PASS')assert(existsSync(join(logs,last.log)),'Missing log for '+name);
  if(v.status){
    const running=last?.status==='RUNNING'&&last.pid;
    let status=last?.status??(existsSync(join(logs,name+'.log'))?'NO EXIT YET':'NOT RUN');
    if(running){try{process.kill(last.pid,0)}catch{status='INTERRUPTED'}}
    console.log(name,status,last?.code??'');
    if(last?.status!=='PASS') failed++;
    continue;
  }
  if(last){
    if(v.resume && last.status!=='RUNNING' && !(v.retry&&last.status==='FAIL')){
      if(last.status!=='PASS')failed++;
      continue;
    }
    assert(v.resume,'Existing result for '+name+', use --resume or --resume --retry');
    if(last.status==='RUNNING' && last.pid) {
      let running=true;
      try{process.kill(last.pid,0)}catch(e){if(e.code==='ESRCH') running=false;else throw e}
      assert(!running,'Active queue, wait for '+name);
    }
  }
  const attempt=(last?.attempt??0)+1, log=name+(attempt>1?'-'+attempt:'')+'.log';
  const row={name,rev,attempt,log,args,env,started:new Date().toISOString(),pid:process.pid,status:'RUNNING'};
  const save=()=>writeFileSync(record,JSON.stringify(row,null,2)+'\n');
  if(last)writeFileSync(join(logs,name+'-attempt-'+last.attempt+'.json'),JSON.stringify(last,null,2)+'\n');
  save();
  console.log(row.started,name);
  const fd=openSync(join(logs,log),'wx');
  const start=Date.now();
  const r=spawnSync(process.execPath,args,{cwd:copy,stdio:['ignore',fd,fd],
    env:{...process.env,GOMAXPROCS:'1',...env}});
  closeSync(fd);
  row.elapsedMs=Date.now()-start;
  row.code=r.status;row.signal=r.signal;row.status=r.status===0?'PASS':'FAIL';
  if(r.error)row.error=r.error.message;
  // The two capture scripts have no assertion on missing images or page
  // errors. Preserve their actual return code and check coverage separately.
  if(r.status===0&&name==='onfoot-stride-strip'){
    const text=read(join(logs,log));
    if((text.match(/-stride-\d\.png:/g)??[]).length!==12 || text.includes('no walker')||text.includes(' null')){
      row.status='FAIL';row.error='Incomplete stride capture';
    }
  }
  if(r.status===0&&name==='cast-perf'){
    const metrics=JSON.parse(read(join(copy,'tests/out/cast/perf',label+'-phone.json')));
    if(!metrics.frames||metrics.errors.length){row.status='FAIL';row.error='Missing samples or page errors'}
  }
  save();
  console.log(name,row.status,row.elapsedMs+'ms');
  if(row.status==='FAIL')failed++;
}
if(failed)process.exitCode=1;
