// Static URLs at runtime. The independent studio embeds the same four files
// via tools/chad/build.mjs so that it still opens from a phone's Files app.
export const files=['portrait.webp','surface.webp','portrait-lite.webp','surface-lite.webp'];
export const maps=files.map(name=>(typeof document==='undefined'?'public/od-chad/':'./od-chad/')+name);
export const prepared=new Map<string,HTMLImageElement>();
export async function preflight(ultra:boolean) {
  const tier=ultra?maps:maps.slice(2);
  const loaded=await Promise.all(tier.map(async url=>{
    const img=new Image();
    img.src=url;
    await img.decode();
    if(!img.naturalWidth||!img.naturalHeight)throw Error('Empty portrait texture');
    return img;
  }));
  tier.forEach((url,i)=>prepared.set(url,loaded[i]));
}
