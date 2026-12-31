// node tests/city-v2-garden.mjs [--src=.] [--break-stem]
// Compare the browser-rasterised texture, including mip source pixels, in
// both map states. Do not start the renderer, add a light or alter the game.
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const root=resolve(process.argv.find(x=>x.startsWith('--src='))?.slice(6)||'.');
const {outputFiles}=await build({entryPoints:[resolve(root,'src/game/anaheim/Planting.ts')],
  bundle:true,write:false,globalName:'Plant',format:'iife',define:{'import.meta.env':'{}'}});
const browser=await chromium.launch({executablePath:process.env.CITY_CHROME||undefined});
const samples=[];
try{
  for(const open of [false,true]){
    const page=await browser.newPage();
    if(open)await page.evaluate(()=>{window.__allStreets=true});
    await page.addScriptTag({content:outputFiles[0].text});
    samples.push(await page.evaluate(fault=>{
      const look={day:{value:1},leaf:{value:1}},bed=new Plant.Planting(look);
      const material=name=>{
        const s={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>',uniforms:{}};
        bed.group.getObjectByName('anaheim-'+name).material.onBeforeCompile(s);
        return s;
      };
      const shader=material('shrubs'),palm=material('palms');
      const map=shader.uniforms.uLeaf.value, {width,height,data}=map.image;
      if(!data||width!==256||height!==256||data.length!==131072||
         palm.uniforms.uLeaf.value!==map||!map.generateMipmaps)throw Error('Unexpected foliage map');
      const book=[],regions=[];
      for(let cell=0;cell<4;cell++){
        const mask=new Uint8Array(128*128);
        let h=2166136261;
        for(let i=0;i<mask.length;i++){
          const source=2*((cell&1)*128+((cell>>1)*128+(i>>7))*256+(i&127));
          mask[i]=+(data[source]>=107);
          h=Math.imul(Math.imul(h^data[source],16777619)^data[source+1],16777619);
        }
        book.push(h);
        if(cell!==2)continue;
        if(fault)for(let y=6;y<10;y++)for(let x=6;x<10;x++)mask[128*y+x]=1;
        // Eight-neighbour components at the material's 42% cutoff.
        for(let i=0;i<mask.length;i++)if(mask[i]){
          const stack=[i]; mask[i]=0;
          let size=0;
          while(stack.length){
            const at=stack.pop();size++;
            for(let y=(at>>7)-1;y<=(at>>7)+1;y++)for(let x=(at&127)-1;x<=(at&127)+1;x++){
              const q=y*128+x;
              if(x>=0&&x<128&&mask[q]){mask[q]=0;stack.push(q)}
            }
          }
          regions.push(size);
        }
      }
      look.leaf.value=0;
      const idle=shader.uniforms.uLeaf.value===null;
      bed.dispose();
      return {book,regions:regions.sort((a,b)=>b-a),idle,
        shrub:shader.vertexShader.includes('nearBed'),palm:palm.vertexShader.includes('nearBed')};
    },open&&process.argv.includes('--break-stem')));
    await page.close();
  }
}finally{await browser.close()}
const [base,after]=samples;
for(const i of [0,1,3])assert.equal(base.book[i],after.book[i],'Unexpected change to cell '+i);
assert.notEqual(base.book[2],after.book[2]);
assert(base.idle&&after.idle&&!base.shrub&&after.shrub&&!base.palm&&!after.palm);
console.log('Largest connected regions',after.regions.slice(0,8));
assert(after.regions[0]>2000,'Missing crown');
assert(!after.regions.slice(1).some(size=>size>=4),'Detached leaf');
console.log('PASS 3 cells unchanged. One shared texture, 131072 source bytes. Both release when disabled.');
