import type { BufferGeometry } from 'three';

// The mirror recognises a flat-shaded quad by its consecutive vertex
// numbers. Remember those pairs before sharing exact duplicate corners.
// One CPU bit per far triangle, released with its tile. No extra upload.
export const panelMask=new WeakMap<BufferGeometry,Uint8Array>();
export function rememberPanels(g:BufferGeometry){
  const ix=g.index!.array, far=g.userData.farCount;
  const mask=new Uint8Array(Math.ceil(far/24));
  for(let k=0;k+5<far;k+=3){
    const a=ix[k];
    if(ix[k+1]!==a+1 || ix[k+2]!==a+2 || ix[k+3]!==a || ix[k+4]!==a+2 || ix[k+5]!==a+3)continue;
    const tri=k/3;
    mask[tri>>>3]|=1<<(tri&7);
    k+=3;
  }
  panelMask.set(g,mask);
}
