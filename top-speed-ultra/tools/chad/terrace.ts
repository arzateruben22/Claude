// Original illustration for the portrait studio. Draw once, before the 3D actor.
// All the light positions and marks use one repeatable seed for matching takes.
export function terraceBackdrop(): HTMLCanvasElement {
  const art=document.createElement('canvas');
  art.width=1200;art.height=1800;
  const c=art.getContext('2d')!,W=853,H=1280;
  c.scale(art.width/W,art.height/H);
  c.lineJoin='round';c.lineCap='round';
  let seed=198763;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const ink='#100f1c',warm='#ffc573';
  type Paint=string|CanvasGradient;
  function grad(y:number,end:number,...colors:string[]){
    const brush=c.createLinearGradient(0,y,0,end);
    colors.forEach((v,i)=>brush.addColorStop(i/(colors.length-1),v));
    return brush;
  }
  function rect(x:number,y:number,w:number,h:number,p:Paint){
    c.fillStyle=p;c.fillRect(x,y,w,h);
  }
  function draw(path:string,p:Paint,edge?:string,w=1){
    const form=new Path2D(path);
    c.fillStyle=p;c.fill(form);
    if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke(form)}
  }
  function line(x:number,y:number,x2:number,y2:number,p:string,w=1){
    c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);
    c.strokeStyle=p;c.lineWidth=w;c.stroke();
  }
  function dot(x:number,y:number,r:number,p:Paint){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=p;c.fill();
  }
  function glow(x:number,y:number,r:number,strength=1){
    const light=c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,'#fff3b8');light.addColorStop(.18,'#ffb357af');
    light.addColorStop(.51,'#ff7b272f');light.addColorStop(1,'#ff681300');
    c.save();c.globalAlpha=strength;c.globalCompositeOperation='screen';
    dot(x,y,r,light);c.restore();
  }

  // Dusk over the water. Broken banks of cloud have a copper underside.
  rect(0,0,W,361,grad(0,355,'#121c3a','#293c69','#76628a','#fd956d','#ffda90'));
  const field=Float32Array.from({length:256*256},()=>rnd());
  const mix=(x:number,y:number,t:number)=>x+(y-x)*t;
  function noise(x:number,y:number){
    const ix=Math.floor(x),iy=Math.floor(y);
    x-=ix;y-=iy;x*=x*(3-2*x);y*=y*(3-2*y);
    const at=(i:number,j:number)=>field[(i&255)+((j&255)<<8)];
    return mix(mix(at(ix,iy),at(ix+1,iy),x),mix(at(ix,iy+1),at(ix+1,iy+1),x),y);
  }
  const sky=c.getImageData(0,0,1200,486);
  for(let y=0;y<sky.height;y++)for(let x=0;x<sky.width;x++){
    const row=y+.013*x+16*noise(x/325,y/169)+6*noise(x/85,y/56);
    const cloud=.44*noise(x/218,row/42)+.25*noise(x/96,row/19)+
      .16*noise(x/43,row/9)+.1*noise(x/19,row/6)+.05*noise(x/6,row/3);
    const threshold=.48+.19*y/sky.height;
    const body=Math.min(1,Math.max(0,(cloud-threshold)*21));
    const ledge=Math.max(0,1-53*Math.abs(cloud-threshold+.01));
    const a=body*(.52+.16*noise(x/60,row/18));
    const edge=ledge*.3*y/sky.height;
    const i=(y*sky.width+x)*4;
    sky.data[i]=mix(sky.data[i],30+y*.14,a)+edge*141;
    sky.data[i+1]=mix(sky.data[i+1],42+y*.082,a)+edge*90;
    sky.data[i+2]=mix(sky.data[i+2],78+y*.072,a)+edge*46;
  }
  c.putImageData(sky,0,0);
  for(let i=0;i<53;i++)dot(rnd()*W,162*rnd(),.21+.53*rnd(),'#ffe1ba87');
  const shore=345;
  rect(0,shore,W,H,grad(shore,500,'#504979','#2d345a','#101b32'));
  for(let x=0;x<W;x+=2){
    const h=27*noise(x/78,4)+21*noise(x/123,16)+5*noise(x/5,42);
    rect(x,shore-h,2.2,h,'#796482');
  }
  for(let i=0;i<3000;i++){
    const x=rnd()*W,y=shore+rnd()*152;
    rect(x,y,2+15*rnd(),.21+.73*rnd(),rnd()<.64?'#0f153967':'#bf95a74d');
  }
  function reflection(x:number,w:number,h:number,p:string){
    for(let i=0;i<h;i++){
      const v=rnd();
      rect(x+(rnd()-.55)*(w+6*v),shore+v*h,.5+rnd()*(1+.41*w),.2+rnd()*.82,p);
    }
  }
  for(let i=0;i<110;i++){
    const x=rnd()*W,w=3+12*rnd(),h=3+38*rnd();
    rect(x,shore-h,w,h,'#434364');
    for(let j=0;j<9;j++)rect(x+rnd()*w,shore-rnd()*h,1.2,1.35,'#ffc58592');
    if(rnd()<.32)reflection(x,w,41+rnd()*72,'#ef97633d');
  }
  // Offset terraces, narrow setbacks, service rooms and window grids.
  function tower(x:number,y:number,w:number,step:number,light:number,balcony=false){
    const shadow=Math.ceil(w*.27),h=shore-y;
    const wall=grad(y,shore,'#17192f','#282743','#33314e');
    rect(x+3,y-6,.49*w,8,ink);
    rect(x+6,y-8,.15*w,2,ink);
    rect(x-1,y-1,w+2,h+1,ink);
    rect(x,y,w,h,wall);
    rect(x,y,shadow,h,'#15162c');
    rect(x+shadow,y,1.4,h,'#555073');
    rect(x+w-.91,y,.84,h,'#bb775a');
    for(let j=y+3;j<shore-2;j+=step){
      const lit=rnd();
      if(balcony){
        rect(x-1.4,j-.4,w+3,1.6,ink);
        rect(x+shadow,j-.4,w-shadow,.51,'#a47469');
      }
      for(let k=x+1.4;k<x+w-3;k+=3.47){
        const t=rnd()>light||lit<.17;
        const color=t?(k<x+shadow?'#25273d':'#424366'):
          rnd()<.26?'#ffda8b':rnd()<.5?'#bb8059':'#777daa';
        rect(k,j+1.52,2.12,.48*step,color);
        if(!t&&rnd()<.22)glow(k,j+3,3,.49);
      }
    }
    if(h>85){
      rect(x+shadow+1,y+.3,w-shadow-3,.89,'#ffc68d');
      reflection(x+w/2,w*.51,87,'#0a1336b8');
    }
  }
  tower(580,259,37,7,.35);
  tower(633,239,34,7,.29,true);
  tower(714,251,29,6,.31);
  tower(765,281,36,6,.36,true);
  tower(804,256,32,6,.32);
  tower(658,196,49,7,.45,true);
  tower(665,169,34,7,.3);
  rect(665,196,35,1,'#ffba68');rect(669,169,29,1.1,'#e5b58d');
  line(685,168,685,146,ink,1.5);dot(685,145,1.2,'#ff7650');glow(685,145,4);
  tower(595,288,56,7,.47);
  tower(700,277,43,6,.3,true);
  tower(747,226,22,6,.5);
  tower(734,311,46,7,.47,true);
  for(let x=0;x<W;x+=3+rnd()*5){
    const y=342+rnd()*4;
    dot(x,y,.75+rnd()*.74,'#ffe999');glow(x,y,2+rnd()*6,.73);
    if(rnd()<.42)reflection(x,3,rnd()*74,'#ffbd655e');
  }
  // Sweeping shore drive and lights spilling over its edge onto the bay.
  const drive=(u:number)=>482-123*u+10*Math.sin(u*5);
  for(let j=0;j<400;j++){
    const u=j/399,x=488+u*395,y=drive(u);
    rect(x,y-3,1.3,12-u*6,'#100f22');
    rect(x,y-2,1.3,5,'#935153');
    rect(x,y+3,1.3,1.3,'#f6a054');
    if(!(j%29)){
      rect(x,y+8-5*u,5-2*u,24,'#191931');
      line(x,y,x,y-18+u*6,ink,1.12);line(x,y-18+u*6,x+4,y-18+u*6,ink);
      glow(x+4,y-17+u*6,12-5*u);
      dot(x+4,y-17+u*6,1.4,'#fffad7');
    }
    if(rnd()<.19){
      glow(x,y,9,.77);dot(x,y,1.3,'#fff0bd');
      for(let k=0;k<12;k++)rect(x-1+5*rnd(),y+11+rnd()*35,2,.84,'#ef933a4d');
    }
  }
  // Wide eave to the left, its floor-to-ceiling glazing reflecting sunset.
  draw('M0 0 L124 0 127 418 0 475Z',grad(0,408,'#091122','#343451','#ffc17b'),ink,2);
  for(let x=0;x<=124;x+=32){
    rect(x,0,6,416,ink);rect(x+6,0,.82,410,'#d28a5c');
  }
  draw('M0 139 L189 242 0 309Z',grad(189,292,'#382436','#efa859'),ink,2);
  for(let i=0;i<9;i++)line(i*21,241+i*.17,i*21,303-i*7,'#42252b',1);
  draw('M0 133 L190 233 190 246 0 195Z','#231c27',ink,1.9);
  draw('M0 141 L189 237 189 243 0 170Z','#b47849');
  draw('M0 184 L189 245 0 229Z','#241d2f',ink,1.6);
  for(let j=0;j<4;j++){
    const x=6+32*j;
    rect(x,281-7*j,24,136,grad(270,407,'#f69743','#ffd578','#63333b'));
    rect(x+1,282-7*j,4,133,'#4d2634');
    rect(x+14,282-7*j,1.3,133,'#fff6baa1');
    glow(x+14,308,25,.58);
  }
  draw('M0 355 L145 339 145 448 0 466Z','#282337',ink,2);
  for(let i=0;i<27;i++)line(i*5,356-i*.54,i*5,454,'#201829',1.7);
  draw('M0 380 L160 350 157 359 0 407Z','#855445',ink,1.5);
  for(let x=0;x<146;x+=19){
    line(x,391-x*.23,x,443,ink,4);
    glow(x+7,388-x*.21,10);dot(x+7,388-x*.21,1.52,'#ffe6ab');
  }
  // Angular leaves catching the last light.
  draw('M-4 57 Q82 76 216 -31 L118 0 Q60 45 -2 20Z','#472735',ink,3);
  for(let n=0;n<26;n++){
    const x=rnd()*240,y=60-x*.29;
    const dx=(rnd()-.49)*94,dy=rnd()*93;
    line(x,y-34,x+dx,y+dy,ink,3);
    for(let j=0;j<7;j++){
      const t=rnd(),lx=x+t*dx,ly=y-34+t*(dy+34);
      c.save();c.translate(lx,ly);c.rotate((rnd()-.5)*2.9);
      const k=.47+rnd()*.78;c.scale(k,k);
      draw('M0 0 Q-11 5 1 24 Q10 14 4 4Z',['#8d4e2c','#382937','#c37c38','#f7bb58','#9b5e30'][Math.floor(rnd()*5)],ink,1.4);
      line(0,0,.1,14,ink,.7);line(1,20,4.6,13,'#ffd374',.76);
      c.restore();
    }
  }
  // Distant terrace, then nearer candle-lit tables and evening guests.
  rect(0,491,W,780,grad(490,723,'#432b37','#171522','#0e1020'));
  rect(0,466,W,4,ink);rect(0,465,W,1.3,'#e69c5c');
  for(let i=0;i<31;i++){
    const x=i*30;
    line(x,468,x,515,ink,3);
    line(x+1.5,468,x+1.5,515,'#cf9059',.7);
  }
  for(let j=0;j<19;j++){
    c.save();c.translate(rnd()*W,419+rnd()*71);
    const k=.64+rnd()*.74;c.scale(k,k);
    draw('M-19 96 L-20 39 Q-19 31 -5 27 L-4 19 Q-9 15 -9 6 Q-9 -4 1 -3 Q11 -1 9 10 L6 20 L6 26 Q22 32 23 39 L25 96Z',j%2?'#222035':'#241926',ink,1.3);
    line(-6,2,-9,9,'#d08254',.83);
    c.restore();
  }

  function suit(x:number,y:number,size:number,facing:number,back=false){
    c.save();c.translate(x,y);c.scale(size*facing,size);
    draw('M-22 56 L-19 31 Q-27 7 -11 0 Q9 -9 18 8 L19 19 L18 23 L23 30 Q24 31 20 32 L20 35 L18 37 L19.5 39 Q17 40 18 42 C20 48 12 48 7 47 L10 66 L-21 70Z','#92513f',ink,1.6);
    draw('M-19 28 Q-3 27 -1 36 L12 51 8 62 -20 48Z','#60313a');
    draw('M-20 41 L-25 33 Q-36 10 -20 3 Q-15 -10 4 -7 Q26 -6 22 9 L16 14 L11 13 Q3 13 -2 20 L-3 28 Q-9 23 -10 28 L-8 38Z','#211a27',ink,2);
    draw('M9 22 Q14 18 18 21 L14 23Z',ink);
    draw('M9 25 Q14 21 18 24 L13 25Z','#311423');
    draw('M4 25 L12 26 L2 33 L14 45 Q2 43 -2 34Z','#723743');
    line(19,26,23,30,'#ffc879',1.2);line(14,37,19,36,'#471829');
    draw('M-11 35 C-21 25 -10 20 -7 26 L-5 34 Q-7 40 -11 35Z','#a46348',ink);
    draw('M-11 32 Q-16 24 -8 29 L-10 30 L-9 34Z','#5e3030');
    if(back){
      draw('M-21 42 Q-28 39 -27 26 Q-32 8 -20 1 Q-5 -8 9 -2 Q17 -2 19 12 Q9 12 8 26 Q5 36 -6 36 L-6 43 Q-14 41 -21 46Z','#191622',ink,1.4);
      draw('M8 34 Q3 28 8 23 Q12 22 11 29 Q11 36 8 34Z','#a65e46',ink);
      line(9,26,9,31,'#542e2f',1.2);
    }
    for(let i=0;i<8;i++){
      const strand=new Path2D('M '+(14-i*.49)+' '+(i-1)+' Q-18 '+(i-12)+' -24 '+(9+i*2.2));
      c.strokeStyle=i%3===0?'#ad6946':'#4a2930';c.lineWidth=.66;c.stroke(strand);
    }
    for(let i=0;i<9;i++)line(i-6,38+i*.52,i-10,40+i*.55,'#361928',.61);
    draw('M-19 39 L12 61 16 135 -29 84Z','#cbc4b4',ink,1.8);
    draw('M-23 42 L6 65 L17 122 L17 63 L35 82 Q42 95 47 267 L-84 271 L-75 84 Q-74 76 -45 63Z','#18182a',ink,2.1);
    draw('M-40 60 L-22 47 L9 74 L15 120 L-7 87 L-5 75Z','#292738',ink,1.2);
    draw('M-69 85 L-33 70 3 84 -42 78Z','#3a3445');
    line(19,69,32,81,'#fb9b54');line(35,84,39,100,'#ae6847');
    line(-75,90,-80,135,'#93808a',1.1);
    c.restore();
  }
  function gown(x:number,y:number,size:number,facing:number){
    c.save();c.translate(x,y);c.scale(size*facing,size);
    draw('M-17 47 L-11 32 L-15 18 Q-17 2 -2 0 Q13 -1 15 14 L16 22 L21 27 L18 30 L18 34 L15 37 Q15 42 10 42 L4 41 L5 53 Q13 62 28 64 Q39 65 44 93 L70 289 L-43 294 Q-50 100 -44 73 Q-43 67 -29 62 L-18 57Z','#ad654d',ink,1.5);
    draw('M-15 41 L-4 33 L5 46 7 55 17 61 L3 62Z','#6f3742');
    draw('M-37 23 Q-41 0 -23 2 Q-7 -11 9 -1 Q18 4 16 15 L11 12 Q8 18 3 27 L-6 23 Q-12 27 -6 32 L-18 43 Q-34 37 -30 28Z','#251525',ink,1.5);
    for(let i=0;i<8;i++){
      draw('M'+(i-16)+' 6 Q-22 '+(i+9)+' -16 '+(i+28)+' L-18 36 Q-28 15 '+(i-16)+' 6Z',i%2?'#a85531':'#642d32');
    }
    for(let i=0;i<9;i++){
      const strand=new Path2D('M '+(12-i*.47)+' '+(i-1)+' Q-17 '+(i-10)+' -11 '+(26+i*.8));
      c.strokeStyle=i%3===0?'#c37448':'#572c30';c.lineWidth=.54;c.stroke(strand);
    }
    if(size>1.4){
      draw('M-21 12 Q-20 -3 -4 -3 Q10 -5 16 5 Q21 16 11 29 Q4 36 -2 35 Q-16 30 -21 12Z','#231626',ink,1.3);
      draw('M10 32 C6 20 14 22 14 25 Q12 34 10 32Z','#a65c4b',ink);
      line(11,31,10,42,warm,1.04);dot(10,42,1.42,'#ffedbf');
      for(let i=0;i<7;i++){
        const strand=new Path2D('M '+(14-i*.37)+' '+(5+i*.75)+' Q-14 '+(i-12)+' -13 '+(16+i*1.3));
        c.strokeStyle=i%3===0?'#975139':'#5b2b2d';c.lineWidth=.61;c.stroke(strand);
      }
    }else{
      line(11,19,15,17,ink);line(12,21,16,20,ink,1.6);line(11,33,17,34,'#481828');
    line(17,23,20,27,'#ffc375');line(-6,30,-6,39,warm,.9);dot(-6,40,1.6,'#ffe39c');
    }
    draw('M-32 82 Q2 112 32 85 L31 119 Q23 128 27 155 L56 295 -48 294Z','#121221',ink);
    line(-33,62,-32,85,ink,2);line(22,63,29,91,ink,2);
    line(26,64,37,70,'#ffd77e',1.3);line(37,70,42,83,warm,1.42);
    draw('M-23 61 Q-10 62 12 82 Q-9 69 -23 61Z','#89433b');
    line(-25,96,10,111,'#382938',2);line(-23,102,-2,113,'#372339');
    c.restore();
  }
  suit(624,434,.93,-1);gown(702,441,.87,1);
  suit(777,419,1.46,-1,true);gown(859,447,1.44,-1);
  suit(99,416,1.48,1,true);gown(21,426,1.66,1);
  function table(x:number,y:number,w:number){
    c.save();c.translate(x,y);
    c.beginPath();c.ellipse(0,0,w,11,0,0,Math.PI*2);
    c.fillStyle=grad(-10,11,'#472638','#8f523f','#9b5c43');c.fill();
    c.strokeStyle=ink;c.lineWidth=2;c.stroke();
    draw('M-'+w+' 1 Q0 20 '+w+' 1 L'+(w+6)+' 115 L-'+(w+6)+' 115Z',grad(7,86,'#5b3541','#140f1d'),ink,1.6);
    for(let i=-w;i<w;i+=8+rnd()*11){
      const depth=11*Math.sqrt(1-i*i/(w*w));
      line(i,depth+2,i*1.19,104,'#1c1324',1.4+rnd()*3);
      line(i+3,depth+3,i*1.19+2,46,'#a0644e',.89);
    }
    for(let j=-1;j<2;j+=2){
      c.save();c.translate(j*w*.62,0);
      draw('M-6 -53 Q-7 -31 0 -28 Q7 -31 6 -53Z','#6433398f','#ffdda8',1.3);
      draw('M-5 -43 Q-6 -32 0 -29 Q6 -32 5 -43Z','#d88635');
      line(-4,-48,-3,-35,'#fff2c5',1.4);line(0,-29,0,-4,'#fbce8c');
      line(-7,-2,7,-2,'#f2b477');glow(-5,-49,6,.67);
      c.restore();
    }
    rect(-10,-29,20,26,grad(-29,-3,'#fff5bf','#dd7939'));
    rect(-9,-24,2,19,'#ffdb78');rect(-6,-24,1,19,'#ffbe58');
    glow(0,-24,44);glow(0,-25,17);dot(0,-26,2,'#fffae7');
    line(-18,4,14,3,'#f7ab50',1.2);c.restore();
  }
  table(661,564,63);table(169,587,55);
  for(let i=0;i<36;i++){
    const x=rnd()*W,y=428+96*rnd();
    glow(x,y,1.45+4.3*rnd(),.4);
  }
  rect(0,552,W,380,grad(556,711,'#100f2000','#100f2026','#100f20'));
  // Fine print texture on the sky as well as the architecture, never the actor.
  const print=c.getImageData(0,0,1200,1080);
  for(let y=0;y<print.height;y++)for(let x=0;x<print.width;x++){
    const i=4*(y*print.width+x);
    const hatch=(x+y+Math.floor(6*noise(x/69,y/83)))%5===0;
    const d=(rnd()+rnd()-1)*16+(hatch?-5:1);
    for(let j=0;j<3;j++)print.data[i+j]+=d;
  }
  c.putImageData(print,0,0);
  return art;
}
