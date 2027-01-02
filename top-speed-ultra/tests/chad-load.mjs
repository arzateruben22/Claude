// Host tests use the game's actor and wardrobe, with Three shared across
// the bundle. WebP decoding is checked separately in the complexion test.
import {build} from 'esbuild';
import {Texture,TextureLoader} from 'three';
export async function load(includes='',modelLoader='empty'){
  const result=await build({
    stdin:{resolveDir:process.cwd(),contents:`
      export {realDriver} from './src/onfoot/chad/actor';
      export {castPerson} from './src/onfoot/cast';
      export {IDS,change,defaults,resolve} from './src/ultra/wardrobe/outfits';
      ${includes}`},
    format:'esm',platform:'node',bundle:true,write:false,
    loader:{'.glb':modelLoader,'.webp':'empty','.png':'empty','.jpg':'empty','.svg':'empty'},
    plugins:[{name:'shared-three',setup(b){
      b.onResolve({filter:/^three(\/.*)?$/},a=>({path:import.meta.resolve(a.path),external:true}));
    }}]
  });
  const api=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
  TextureLoader.prototype.load=(url,ready)=>{const t=new Texture();t.name=url;ready?.(t);return t};
  function make(tier,id,lod=0){
    return api.realDriver({...api.castPerson('chad'),lod,quality:tier==='ultra'?'high':'phone',
        wardrobe:id?api.change(api.defaults(),id,'classic'):undefined,wardrobePreview:!!id},tier);
  }
  return {...api,make};
}
