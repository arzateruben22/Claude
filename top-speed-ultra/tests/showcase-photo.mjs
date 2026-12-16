// Exercise the actual Photo Mode export without a network, WebGL context, device or share destination.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const src=await readFile('src/ui/PhotoMode.tsx','utf8');
const {outputFiles}=await build({
  stdin:{contents:src+'\nexport {takePhoto};',loader:'tsx',resolveDir:resolve('src/ui')},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
  loader:{'.css':'empty','.webp':'dataurl'},define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},
});
const exported={};
new Function('module',outputFiles[0].text)(exported);
const url='https://claude.ai/artifact/3RkEetQBRvcm3dpNeVwMgV';
const sent=[],text=[];
let urlSupport=true;
Object.defineProperty(globalThis,'navigator',{value:{
  canShare:payload=>!!payload.files && (urlSupport || !payload.url),
  share:async payload=>sent.push(payload),
}});
globalThis.Image=class { set src(_){ this.onerror(); } };
const ctx={
  filter:'none',drawImage(){},fillRect(){},createLinearGradient(){return {addColorStop(){}};},
  fillText:(s,x,y,width)=>text.push({s,x,y,width}),
};
const canvas={getContext:()=>ctx,toBlob:f=>f(new Blob(['offline'],{type:'image/png'}))};
globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return canvas;}};
for(const [width,height] of [[375,812],[1440,810]]) {
  text.length=0;
  const result=await exported.exports.takePhoto({photoFrame:()=>({width,height})},'Original');
  assert.equal(result,'shared');
  assert.equal(canvas.width,width); assert.equal(canvas.height,height);
  const print=text.find(t=>t.s===url);
  assert.ok(print && print.x>=0 && print.x+print.width<=width && print.y<height);
  const payload=sent.at(-1);
  assert.equal(payload.files[0].name,'oc-ultra-photo.png');
  assert.equal(payload.url,urlSupport?url:undefined);
  urlSupport=false;
}
console.log('PASS photo URLs, unchanged PNG sizes at 375 and 1440, web share URL and files-only fallback');
