import { harborRange } from './HarborZone';

type Build = typeof import('./Harbor')['harborBuilding'];
export let harborBuilding:Build|undefined;
export let harborParts:typeof import('./Harbor')['harborParts']|undefined;
export let prepareHotel:typeof import('./Harbor')['prepareHotel']|undefined;
let loading:Promise<void>|undefined;

// A two-tile window at 160 m/tile, the current tile's far edge, and the
// 183 m lot buffer can first intersect at 663 m. At 200 mph there are
// still over four seconds to unpack the local chunk when driving in.
// Never wait during a drive. If the module cannot load, the ordinary
// building generator remains available and no half-loaded tile is used.
export function approachHarbor(x:number,z:number) {
  if (harborBuilding || harborRange(x,z)>1050) return;
  return loading ??= import('./Harbor').then(module=>{
    harborBuilding=module.harborBuilding;
    prepareHotel=module.prepareHotel;
    harborParts=module.harborParts;
  },()=>{
    // A failed network fetch must not start a new request every frame.
    // Retain the original buildings for the rest of this page session.
  });
}
