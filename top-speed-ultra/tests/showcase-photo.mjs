// Exercise the actual Photo Mode export without a network, WebGL context, device or share destination.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const src=await readFile('src/ui/PhotoMode.tsx','utf8');
async function photo(ios=false) {
  const {outputFiles}=await build({
    stdin:{contents:src+'\nexport {takePhoto};',loader:'tsx',resolveDir:resolve('src/ui')},
    bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
    loader:{'.css':'empty','.webp':'dataurl'},define:{'__IOS_APP__':JSON.stringify(ios),'import.meta.env':JSON.stringify(ios?{
      VITE_OC_GAME_URL:'https://play.invalid/oc',VITE_OC_IOS_GAME_URL:'https://store.invalid/oc',
    }:{}),'process.env.NODE_ENV':'"production"'},
  });
  const exported={};
  new Function('module',outputFiles[0].text)(exported);
  return exported.exports.takePhoto;
}
const takePhoto=await photo();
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
  const result=await takePhoto({photoFrame:()=>({width,height})},'Original');
  assert.equal(result,'shared');
  assert.equal(canvas.width,width); assert.equal(canvas.height,height);
  const print=text.find(t=>t.s===url);
  assert.ok(print && print.x>=0 && print.x+print.width<=width && print.y<height);
  const payload=sent.at(-1);
  assert.equal(payload.files[0].name,'oc-ultra-photo.png');
  assert.equal(payload.url,urlSupport?url:undefined);
  urlSupport=false;
}
urlSupport=true;
text.length=0;
globalThis.window={};
const ios=await photo(true);
assert.equal(await ios({photoFrame:()=>({width:393,height:852})},'Original'),'shared');
assert.ok(text.some(t=>t.s==='https://store.invalid/oc'));
assert.equal(sent.at(-1).url,'https://store.invalid/oc');
// WKWebView's bridge receives only PNG bytes. The configured link remains visible in the image.
globalThis.FileReader=class { async readAsDataURL(file) {
  this.result='data:image/png;base64,'+Buffer.from(await file.arrayBuffer()).toString('base64');
  this.onload();
}};
const bridge=[];
window.webkit={messageHandlers:{ocShare:{postMessage:async message=>{bridge.push(message);return 'shared';}}}};
text.length=0;
assert.equal(await ios({photoFrame:()=>({width:393,height:852})},'Original'),'shared');
assert.ok(text.some(t=>t.s==='https://store.invalid/oc'));
assert.deepEqual(bridge,[{kind:'photo',base64:Buffer.from('offline').toString('base64')}]);
console.log('PASS iPhone build photo URL override and mock native bridge, preview photo URLs, unchanged PNG sizes at 375 and 1440, web share URL and files-only fallback');
