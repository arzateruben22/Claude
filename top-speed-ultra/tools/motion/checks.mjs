// Run from top-speed-ultra. A fresh Node process is required for the
// negative arm because the rig fixture reads its switch once on import.
// node --expose-gc tools/motion/checks.mjs [--break] [feet joints ...]
import {performance} from 'node:perf_hooks';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {appendFileSync,mkdirSync,writeFileSync} from 'node:fs';

const broken=process.argv.includes('--break');
const names=process.argv.slice(2).filter(s=>!s.startsWith('--'));
const kinds=['reversal','kerb','recovery','walk-cycle','slope','feet','joints','blend','variety','contact','talk','rate','cost',
  'input','run','stride','redraw','drive','seat','wave','clap','hand','props','react','style','dance'];
const selected=names.length?names:kinds;
assert(selected.every(k=>kinds.includes(k)),'Unknown motion check');
const head=process.env.MOTION_REVISION||execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim();
assert(/^[a-f0-9]{7,40}$/i.test(head),'Expected a commit hash');
const out='tests/out/motion/checks/'+head+'-'+(broken?'broken':'normal')+'-'+Date.now();
mkdirSync(out,{recursive:true});
console.log(out);
for(const name of selected){
  const path=out+'/'+name+'.txt';
  const start=performance.now();
  const original=console.log;
  writeFileSync(path,'');
  console.log=(...args)=>{appendFileSync(path,args.join(' ')+'\n');original(...args)};
  let result='FAIL';
  try {
    await import('../../tests/motion-'+name+'.mjs');
    result=broken?'MISSED':'PASS';
  } catch(err){
    const deliberate=broken&&err?.code==='ERR_ASSERTION';
    result=deliberate?'CAUGHT':'FAIL';
    console.log(err.name,err.message);
    if(!deliberate)console.error(err.stack);
  } finally { console.log=original }
  const line=[name,result,((performance.now()-start)/1000).toFixed(2)+'s'].join(' ');
  console.log(line);
  appendFileSync(out+'/summary.txt',line+'\n');
  if(!['PASS','CAUGHT'].includes(result))process.exitCode=1;
}
