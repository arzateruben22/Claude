// node tools/chad/review.mjs --original       # frozen game figure + body and head sheets
// node tools/chad/review.mjs --set=head-01 --level=ultra   # source-built study
// node tools/chad/review.mjs --body --set=chest23 --chest   # active driver at 1.42 m camera height
// --reuse skips bundling to repeat a capture from its archived page.
import {chromium} from 'playwright';
import {spawnSync} from 'node:child_process';
import {writeFileSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
import {studio} from './build.mjs';
const flag={type:'boolean'},str={type:'string'};
const {values:v}=parseArgs({options:{set:str,original:flag,reuse:flag,body:flag,chest:flag,level:str,chrome:str}});
const set=v.set??(v.original?'before':'head-01'),level=v.level??'ultra';
assert(/^[a-z0-9_-]+$/i.test(set)&&['ultra','retro','mid','far'].includes(level));
assert(set!=='before'||v.original,'Keep original records separate.');
assert(!v.chest||v.body&&!v.original,'Chest view requires the new driver and --body.');
const dir=resolve('tests/out/chad',set),file=join(dir,'index.html');
if(!v.reuse)await studio(dir,!!v.original);
const meta={set,level,sha256:createHash('sha256').update(readFileSync(file)).digest('hex'),frames:[]};
const browser=await chromium.launch({executablePath:v.chrome??process.env.CHAD_CHROME,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
function joinFrames(stems,columns,name){
  const rows=[];
  for(let i=0;i<stems.length;i+=columns)
    rows.push('(',...stems.slice(i,i+columns).map(stem=>join(dir,stem+'.png')),'+append',')');
  const r=spawnSync('magick',['-limit','thread','1',...rows,'-append','-define','png:compression-level=3',join(dir,name+'.png')],{stdio:'inherit'});
  if(r.error)throw r.error;
  assert.equal(r.status,0);
}
try{
  const page=await browser.newPage();
  const errors=[];
  page.setDefaultTimeout(240000);
  page.on('pageerror',e=>{errors.push(String(e).slice(0,280));console.error(errors.at(-1))});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,280));console.error(errors.at(-1))}});
  await page.goto(pathToFileURL(file).href+'?capture=1&level='+level+(v.body?'&body=1':'')+(v.chest?'&chest=1':''));
  await page.waitForFunction(()=>window.__chad?.frame!==undefined);
  if(!v.original)await page.waitForFunction(()=>window.__chadMaps===0);
  const head=[['front',0],['right-three-quarter',Math.PI/4],['right',Math.PI/2],['right-back',3*Math.PI/4],
    ['back',Math.PI],['left-back',-3*Math.PI/4],['left',-Math.PI/2],['left-three-quarter',-Math.PI/4],['high',-.13,1.04]];
  const body=[['front',0],['three-quarter',.7],['side',Math.PI/2],['back',Math.PI]];
  for(const [batch,views,w,h,cols] of [...(v.body?[]:[['heads',head,480,560,3]]),...((v.original||v.body)?[['body',body,464,870,4]]:[])]){
    const stems=[];
    for(const [label,yaw,tilt=0] of views){
      const stem=(batch==='heads'?'head-':'body-')+label;
      const {png,info}=await page.evaluate(input=>window.__chad.frame(...input),[w,h,batch==='heads',yaw,tilt]);
      assert.equal(info.mode,v.original?'original':'candidate');
      assert.equal(info.level,level);
      if(v.chest)assert(Math.abs(info.cameraHeight-1.42)<1e-6);
      assert(info.calls>0&&info.triangles>0);
      assert.deepEqual(errors,[]);
      const buf=Buffer.from(png,'base64');
      assert.equal(buf.readUInt32BE(16),w);assert.equal(buf.readUInt32BE(20),h);
      writeFileSync(join(dir,stem+'.png'),buf);
      meta.frames.push({stem,...info});stems.push(stem);
    }
    joinFrames(stems,cols,batch);
    console.log(set,batch,views.length,meta.frames.at(-1).triangles,'triangles');
  }
  writeFileSync(join(dir,'capture.json'),JSON.stringify(meta,null,2)+'\n');
}finally{await browser.close()}
