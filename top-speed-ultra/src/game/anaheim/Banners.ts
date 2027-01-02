// Original street banners for the resort corridor and Platinum Triangle.
// The two panels are rotated onto rows 22–23 of the existing sign canvas.
import { paintStores, storePanels, type Shop } from './Shopfronts';
import { harborPanel, type HarborPanel } from './HarborPanels';
export interface Banner { x:number; z:number; h:number; ballpark:boolean; shop?:Shop; harbor?:HarborPanel }

export function paintBanners(c:CanvasRenderingContext2D) {
  paintStores(c);
  for (const park of [false,true]) {
    c.save();
    c.translate(park ? 256 : 0,960);
    c.rotate(-Math.PI/2);
    c.beginPath();c.rect(0,0,80,256);c.clip();
    const base=park ? '#182d48' : '#005052';
    const bright=park ? '#ed6839' : '#10a795';
    const sky=c.createLinearGradient(0,0,0,122);
    sky.addColorStop(0,bright);sky.addColorStop(1,base);
    c.fillStyle=sky;c.fillRect(0,0,80,256);
    c.fillStyle='#ffbd4d';
    c.beginPath();c.arc(38,48,29,0,2*Math.PI);c.fill();
    c.strokeStyle=base;c.lineWidth=4;
    if (park) {
      // An open ribbed canopy under the sunset.
      for(let i=0;i<6;i++) {
        const y=35+i*10;
        c.beginPath();c.moveTo(-4,y+13);c.lineTo(39,y);c.lineTo(84,y+13);c.stroke();
      }
    } else {
      c.beginPath();c.moveTo(52,93);c.quadraticCurveTo(33,57,34,36);c.stroke();
      c.fillStyle=base;
      for (let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        c.beginPath();c.moveTo(34,36);
        c.quadraticCurveTo(34+26*Math.cos(a),22+20*Math.sin(a),34+34*Math.cos(a),43+29*Math.sin(a));
        c.quadraticCurveTo(34+16*Math.cos(a),33+18*Math.sin(a),34,36);c.fill();
      }
    }
    c.fillStyle='#fff3d8';c.fillRect(12,92,56,2);
    c.fillStyle='#ffc055';c.fillRect(0,242,80,6);c.fillStyle=bright;c.fillRect(0,248,80,8);
    c.translate(41,168);c.rotate(-Math.PI/2);c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#fff7e3';c.font='bold 31px sans-serif';c.fillText('ANAHEIM',0,0,127);
    c.restore();
  }
}

export function bannerPanels(banners:Banner[],pos:number[],uv:number[],sheetReady=false) {
  for(const banner of banners) {
    if(banner.harbor){if(sheetReady)harborPanel(banner.harbor,pos,uv);continue;}
    if (banner.shop) { storePanels(banner,banner.shop,pos,uv); continue; }
    const {x,z,h,ballpark}=banner;
    const c=Math.cos(h),s=Math.sin(h);
    // Out over the sidewalk, from the upright towards the kerb.
    for(const face of [1,-1]) for(const i of [0,2,1,0,3,2]) {
      const right=i===1 || i===2,bottom=i>1;
      const d=0.62+(right ? -0.55 : 0.55)*face;
      pos.push(x+d*c,bottom ? 3.36 : 6.87,z-d*s);
      uv.push(((ballpark ? 256 : 0)+(bottom ? 254 : 2))/1024,(right ? 142 : 66)/1024);
    }
  }
}
