// node tools/motion/cost-series.mjs [number of independent processes]
// Repeat the original gate unchanged. If any run fails, the exit status
// stays nonzero. Keep all samples, including startup and noisy runs.
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync,openSync,closeSync,mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const count=Number(process.argv[2]??3);
assert(Number.isInteger(count)&&count>=3&&count<=21,'Choose 3 to 21 independent samples');
const revision=execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim();
const dir='tests/out/motion/cost/'+revision+'-'+Date.now();
mkdirSync(dir,{recursive:true});
const rows=[];
console.log(dir);
for(let i=1;i<=count;i++) {
  const path=dir+'/'+i+'.txt';
  const fd=openSync(path,'wx');
  const result=spawnSync(process.execPath,['--expose-gc','tests/motion-cost.mjs'],{
    stdio:['ignore',fd,fd],env:{...process.env,GOMAXPROCS:'1'}
  });
  closeSync(fd);
  const log=readFileSync(path,'utf8');
  const times=log.match(/ms\/frame old ([0-9.]+) new ([0-9.]+) delta ([-0-9.]+)/);
  const memory=log.match(/delta ([-0-9]+) bytes.*bundles ([-0-9]+) bytes/);
  const row={trial:i,status:result.status===0&&times&&memory?'PASS':'FAIL',
    ...times&&{before:Number(times[1]),after:Number(times[2]),delta:Number(times[3])},
    ...memory&&{heap:Number(memory[1]),gzip:Number(memory[2])}
  };
  rows.push(row);
  if(row.status!=='PASS')process.exitCode=1;
  console.log(JSON.stringify(row));
  writeFileSync(dir+'/summary.json',JSON.stringify({revision,rows},null,2)+'\n');
}
