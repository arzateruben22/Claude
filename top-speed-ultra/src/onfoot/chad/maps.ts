// Static URLs at runtime. The independent studio embeds the same four files
// via tools/chad/build.mjs so that it still opens from a phone's Files app.
export const files=['portrait.webp','surface.webp','portrait-lite.webp','surface-lite.webp'];
export const maps=files.map(name=>(typeof document==='undefined'?'public/od-chad/':'./od-chad/')+name);
export const prepared=new Map<string,HTMLImageElement>();
export async function preflight(ultra:boolean) {
  if(typeof location!=='undefined'&&location.protocol==='file:')throw Error('External portrait maps require a web origin');
  const tier=ultra?maps:maps.slice(2);
  const loaded=await Promise.all(tier.map(async url=>{
    const img=new Image();
    // Require readable texture data up front. A file URL may decode and
    // still be forbidden during WebGL upload on an opaque browser origin.
    img.crossOrigin='anonymous';
    img.src=url;
    await img.decode();
    if(!img.naturalWidth||!img.naturalHeight)throw Error('Empty portrait texture');
    return img;
  }));
  // A slow decode may finish after the preview timed out or ran low on memory.
  // Keep these images local until the caller accepts the complete set.
  return ()=>tier.forEach((url,i)=>prepared.set(url,loaded[i]));
}
