import type { Texture } from 'three';
import { ownPixels } from '../render/own-pixels';

// Retro only. Six shop signs and a repeated field of warning dots share
// the gap between the speed plates and their metal back on the street sheet.
export interface Legend { legend:string; trim:number }
export interface HarborPanel {
  slot:number;
  points:number[][];
  legends?:Legend[];
}
const X=300,Y=800,W=696,H=76;
export const DOTS=6;
function cell(slot:number) {
  return slot===DOTS ? [628,4,68,68] : [slot%3*208,2+Math.floor(slot/3)*36,206,34];
}

// One small temporary canvas on first approach, copied to the owned pixels
// so a context restore uses exactly the same labels. No new GL texture.
export function paintHarborSheet(texture:Texture,limits:Map<number,number>,labels:Legend[]) {
  const image=texture.image as ImageData;
  if(labels.length!==DOTS||!image.data||image.width!==1024||image.height!==1024)return false;
  for(const x of limits.values())if(x+56>X)return false;
  const ink=ownPixels(W,H,c=>{
    c.fillStyle='#095d4a';c.fillRect(0,0,W,H);
    c.textAlign='center';c.textBaseline='middle';c.font='900 21px sans-serif';
    labels.forEach(({legend,trim},slot)=>{
      const [x,y,w,h]=cell(slot);
      c.fillStyle='#'+trim.toString(16).padStart(6,'0');c.fillRect(x,y,w,h);
      c.fillStyle='#ffe4ba';c.fillText(legend,x+w/2,y+h/2+1,w-12);
    });
    const [x,y,w,h]=cell(DOTS);
    c.fillStyle='#f0b62c';c.fillRect(x,y,w,h);
    c.fillStyle='#9d6922';
    for(let i=0;i<5;i++)for(let j=0;j<4;j++){
      c.beginPath();c.arc(x+w*(i+.5)/5,y+h*(j+.5)/4,3.3,0,Math.PI*2);c.fill();
    }
  },true);
  if(!ink)return false;
  for(let y=0;y<H;y++) image.data.set(ink.data.subarray(4*y*W,4*(y+1)*W),4*((Y+y)*1024+X));
  texture.needsUpdate=true;
  return true;
}

export function harborPanel({points,slot}:HarborPanel,pos:number[],uv:number[]) {
  const [x,y,w,h]=cell(slot);
  for(const i of [0,1,2,0,2,3]){
    pos.push(...points[i]);
    uv.push((X+x+(i===1||i===2?w-1:1))/1024,1-(Y+y+(i<2?h-1:1))/1024);
  }
}
