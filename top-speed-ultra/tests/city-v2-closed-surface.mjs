// The street switch is fixed during page startup. Its two settings must
// never require an extra program on the first turn onto the boulevard.
// node tests/city-v2-closed-surface.mjs [--closed=control] [--open=previous]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {parseArgs} from 'node:util';
import {ShaderLib} from 'three';
const {values:v}=parseArgs({options:{closed:{type:'string'},open:{type:'string'},'break-gate':{type:'boolean'}}});
async function surface(dir,mode){
  const script=await build({
    stdin:{resolveDir:resolve(dir),contents:"export {streetMaterial} from './src/game/anaheim/StreetMesh';"},
    bundle:true,platform:'node',format:'esm',write:false,define:{'import.meta.env':'{}'},
    plugins:[{name:'raw',setup(b){
      b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
    }}],
  });
  globalThis.__allStreets=mode;
  let lib;
  try{
    lib=await import('data:text/javascript;base64,'+Buffer.from(script.outputFiles[0].contents).toString('base64')+'#'+mode);
  }catch(e){throw new Error(e.message)}
  const mat=lib.streetMaterial({value:1},{value:true});
  const shader={...ShaderLib.lambert,uniforms:{}};
  mat.onBeforeCompile(shader);
  mat.dispose();
  return shader;
}
function same(a,b){
  for(const key of ['vertexShader','fragmentShader']){
    const code=s=>s[key].replace(/\/\/[^\n]*/g,'').replace(/\s+/g,' ').trim();
    const x=code(a),y=code(b);
    if(x===y)continue;
    let i=0;
    while(x[i]===y[i])i++;
    assert.fail(key+' differs at '+i+' '+x.slice(i,i+120)+' vs '+y.slice(i,i+120));
  }
  assert.deepEqual(Object.keys(a.uniforms).sort(),Object.keys(b.uniforms).sort());
}
const closed=await surface('.',false),open=await surface('.',true);
if(v['break-gate'])closed.fragmentShader+='\nuniform bool urbanHarbor;';
assert(!/urbanHarbor|hbRoom|harborRoom|hbPaving|hbLounge|coastal/.test(closed.fragmentShader),'Harbor code in the closed shader');
assert(!('urbanHarbor' in closed.uniforms));
for(const word of ['uniform bool urbanHarbor','hbRoom','hbPaving','hbLounge','coastal','glimmer']){
  assert(open.fragmentShader.includes(word),'missing open path '+word);
}
assert('urbanHarbor' in open.uniforms);
if(v.closed)same(closed,await surface(v.closed,false));
if(v.open)same(open,await surface(v.open,true));
console.log('Fragment bytes, closed',Buffer.byteLength(closed.fragmentShader),'open',Buffer.byteLength(open.fragmentShader));
console.log('PASS. Compared references',v.closed??'none',v.open??'none');
