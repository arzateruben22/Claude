// Offline inspection of the six primary Harbor views at one light.
// node tools/city-v2/block-review.mjs --before=aligned --after=proof21 --light=golden
// Uses only game images. Unedited, original-size PNGs stay with their JSON.
// The embedded copies are downsampled for a phone and never used for tests.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {captures,evidence,sameView} from './proof.mjs';
const str={type:'string'};
const {values:v}=parseArgs({options:{before:str,after:str,light:str}});
const titles={noon:'Midday',golden:'Golden hour',night:'Night',wet:'Night in the rain'};
assert(Object.hasOwn(titles,v.light));
for(const dir of [v.before,v.after])assert.match(dir,/^[a-z0-9-]+$/);
const [base,next]=[v.before,v.after].map(name=>captures(join(evidence,name),true));
const views=Array.from({length:6},(_,i)=>{
  const name='harbor-0'+(i+1)+'-'+v.light+'-ultra-wide';
  const a=base.get(name),b=next.get(name);
  assert(a&&b,'Missing '+name);
  sameView(a,b);
  for(const field of ['id','s','lane','reverse','lookYaw','shape','quality','actualQuality','time','weather','style','canvas','dpr']){
    assert.deepEqual(a[field],b[field],name+' '+field);
  }
  return [a,b];
});
for(const side of [0,1]){
  const hashes=new Set(views.map(pair=>pair[side].hash));
  assert.equal(hashes.size,1,'Different capture builds');
  assert.match([...hashes][0],/^[0-9a-f]{64}$/);
}
const files=views.map(pair=>pair.map((entry,side)=>{
  const input=join(evidence,side?v.after:v.before,entry.name+'.png');
  const out=spawnSync('magick',['-limit','thread','1',input,'-resize','1536x','-sampling-factor','4:4:4','-quality','92','jpg:-'],{maxBuffer:8e6});
  if(out.error)throw out.error;
  assert.equal(out.status,0,out.stderr.toString());
  assert.equal(out.stdout.readUInt16BE(0),0xffd8);
  const {subject,cam,calls,tris,gpu,hash}=entry;
  return {subject,cam,calls,tris,mib:(gpu.bytes/1048576).toFixed(1),revision:hash.slice(0,10),jpg:'data:image/jpeg;base64,'+out.stdout.toString('base64')};
}));
const layout=readFileSync(new URL('./block-review.html',import.meta.url),'utf8');
const page=layout.replaceAll('@@TIME@@',titles[v.light]).replace('@@RECORDS@@',()=>JSON.stringify(files).replaceAll('<','\\u003c'));
const dest=join(evidence,'Harbor-'+v.light+'.html');
writeFileSync(dest+'.tmp',page);
renameSync(dest+'.tmp',dest);
console.log(dest,Buffer.byteLength(page),'bytes, 6 matched views');
